import { BadRequestException, ConflictException } from '@nestjs/common'
import { and, eq, inArray } from 'drizzle-orm'
import { envelopeSplitKeysTable } from '#/database/schema'
import type { ApplySplitDto, SetSplitKeyDto } from './dto/envelope.dto'
import {
  assertActiveEnvelopes,
  dismissIn,
  e,
  findTransaction,
  lockAccount,
  m,
  splitByKey,
  splitKeyOf,
  type Tx,
} from './envelope-store'

const k = envelopeSplitKeysTable

/** Every envelope of a key exists and is active. */
async function assertKeyEnvelopes(tx: Tx, ids: string[]) {
  if (ids.length === 0) return
  const found = await tx
    .select({ id: e.id, archivedAt: e.archivedAt })
    .from(e)
    .where(inArray(e.id, ids))
  if (found.length !== ids.length) {
    throw new BadRequestException('Unknown envelope in shares')
  }
  if (found.some((f) => f.archivedAt !== null)) {
    throw new BadRequestException('An archived envelope takes no share')
  }
}

/**
 * Replaces an account's split key. Kept rows keep their creation time: it
 * dates the key (offers).
 */
export async function writeSplitKey(
  tx: Tx,
  accountId: string,
  shares: SetSplitKeyDto['shares'],
) {
  const ids = shares.map((s) => s.envelopeId)
  await lockAccount(accountId, tx)
  await assertKeyEnvelopes(tx, ids)
  const kept = await tx
    .select({ envelopeId: k.envelopeId })
    .from(k)
    .where(eq(k.accountId, accountId))
  const keptIds = new Set(kept.map((row) => row.envelopeId))
  const gone = [...keptIds].filter((id) => !ids.includes(id))
  if (gone.length > 0) {
    await tx
      .delete(k)
      .where(and(eq(k.accountId, accountId), inArray(k.envelopeId, gone)))
  }
  for (const share of shares.filter((s) => keptIds.has(s.envelopeId))) {
    await tx
      .update(k)
      .set({ basisPoints: share.basisPoints })
      .where(
        and(eq(k.accountId, accountId), eq(k.envelopeId, share.envelopeId)),
      )
  }
  const added = shares.filter((s) => !keptIds.has(s.envelopeId))
  if (added.length > 0) {
    await tx.insert(k).values(
      added.map((s) => ({
        accountId,
        envelopeId: s.envelopeId,
        basisPoints: s.basisPoints,
      })),
    )
  }
}

/** A saving arriving on an account, locked there and not split yet. */
async function unsplitSaving(tx: Tx, transactionId: string) {
  const row = await findTransaction(transactionId, tx)
  const accountId = row.accountId
  if (
    accountId === null ||
    row.amountCents <= 0 ||
    (row.kind !== 'income' && row.kind !== 'transfer')
  ) {
    throw new BadRequestException(
      'Only a saving arriving on an account is split',
    )
  }
  await lockAccount(accountId, tx)
  const already = await tx
    .select({ id: m.id })
    .from(m)
    .where(and(eq(m.transactionId, row.id), eq(m.reason, 'split')))
  if (already.length > 0) {
    throw new ConflictException('This saving is already split')
  }
  return { ...row, accountId }
}

/**
 * Confirms the split of a saving: the shares given, else the account's key
 * (each share rounded down to the cent, the rest « libre »). Returns the
 * account.
 */
export async function splitSavingIn(
  tx: Tx,
  transactionId: string,
  dto: ApplySplitDto,
): Promise<string> {
  const row = await unsplitSaving(tx, transactionId)
  const shares =
    dto.shares ??
    splitByKey(
      row.amountCents,
      (await splitKeyOf(row.accountId, tx)).filter((key) => key.active),
    )
  const ids = shares.map((s) => s.envelopeId)
  if (new Set(ids).size !== ids.length) {
    throw new BadRequestException('shares: one entry per envelope')
  }
  if (shares.reduce((s, x) => s + x.amountCents, 0) > row.amountCents) {
    throw new BadRequestException('shares: more than the saving')
  }
  if (ids.length === 0) {
    // Nothing set aside: the offer is answered.
    await dismissIn(row.id, tx)
    return row.accountId
  }
  await assertActiveEnvelopes(ids, tx, 'Unknown or archived envelope in shares')
  await tx.insert(m).values(
    shares.map((s) => ({
      envelopeId: s.envelopeId,
      accountId: row.accountId,
      amountCents: s.amountCents,
      onDate: row.bookingDate,
      reason: 'split' as const,
      transactionId: row.id,
    })),
  )
  return row.accountId
}
