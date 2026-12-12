import { and, eq, gte, isNotNull, or, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomUUID } from 'node:crypto'
import { parisToday } from '#/common/calendar'
import { sealShared } from '#/common/encryption/shared-text'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  contactLinksTable,
  receivablePaymentsTable,
  receivablesTable,
  sharedClaimsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { encryptedColumnName } from '#/database/schema/encrypted'
import {
  mirroredOf,
  type Run,
  setForgiven,
  setMirrored,
  type Settled,
  settledOn,
  type Tx,
} from './linked-settled'

/**
 * Each side of a link brought up to date in its own session
 * (`LinkedService.sync`, #561, #705): what one notes or settles is written
 * or mirrored on the other's side. Names, labels and amounts are never
 * logged.
 */

type Db = PostgresJsDatabase<typeof schema>
type Executor = Db | Tx
type Claim = typeof sharedClaimsTable.$inferSelect
type ClaimChanges = Partial<typeof sharedClaimsTable.$inferInsert>

/** The claims' titles under their link's key (#750). */
export const TITLE = encryptedColumnName('shared_claims', 'title')

/** Default title of a claim, when its expense has no category. */
export const DEFAULT_TITLE = 'Dépense'

/** One accepted link, seen from the user's side. */
interface Side {
  linkId: string
  contactId: string
  otherId: string
  acceptedAt: Date
}

/** The signed-in user (`app.user_id`). */
export async function currentUser(executor: Executor): Promise<string> {
  const [row] = await executor.execute<{ id: string | null }>(
    sql`select app_user_id() as id`,
  )
  if (!row?.id) throw new Error('No user in this transaction')
  return row.id
}

/**
 * Brings the user's side of every link up to date, in their own session:
 * shares their new shares with a linked contact, writes the expenses noted
 * for them, follows a new amount, and mirrors what the other side repaid
 * or let go. Idempotent.
 */
export async function syncLinks(tx: Tx, now: Date): Promise<void> {
  const me = await currentUser(tx)
  const links = await tx
    .select({
      id: contactLinksTable.id,
      fromUserId: contactLinksTable.fromUserId,
      toUserId: contactLinksTable.toUserId,
      fromContactId: contactLinksTable.fromContactId,
      toContactId: contactLinksTable.toContactId,
      acceptedAt: contactLinksTable.acceptedAt,
    })
    .from(contactLinksTable)
    .where(
      and(
        isNotNull(contactLinksTable.acceptedAt),
        or(
          eq(contactLinksTable.fromUserId, me),
          eq(contactLinksTable.toUserId, me),
        ),
      ),
    )
  if (links.length === 0) return
  const run: Run = { tx, me, today: parisToday(now), now }
  const contactOf = new Map<string, string>()
  for (const link of links) {
    const mine = link.fromUserId === me
    const side: Side = {
      linkId: link.id,
      contactId: (mine ? link.fromContactId : link.toContactId)!,
      otherId: (mine ? link.toUserId : link.fromUserId)!,
      acceptedAt: link.acceptedAt!,
    }
    contactOf.set(link.id, side.contactId)
    await shareNew(tx, side)
    await shareNewDebts(run, side)
  }
  await syncNoted(run)
  await syncOwed(run, contactOf)
  await syncCredited(run)
}

/**
 * The user's receivables towards a linked contact in `direction` that
 * are no claim's side yet (`unclaimed`): those still open, and any made
 * since the link. With the title their claim takes.
 */
async function openShares(
  tx: Tx,
  side: Side,
  which: { direction: 'i_owe' | 'owed_to_me'; conditions: SQL[] },
) {
  const r = receivablesTable
  const t = transactionsTable
  const s = transactionSplitsTable
  const paid = sql`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${r.id}), 0)`
  return tx
    .select({
      id: r.id,
      amountCents: r.amountCents,
      bookingDate: t.bookingDate,
      categoryName: categoriesTable.name,
    })
    .from(r)
    .innerJoin(t, eq(t.id, r.transactionId))
    .leftJoin(s, eq(s.id, r.splitId))
    .leftJoin(
      categoriesTable,
      eq(categoriesTable.id, sql`coalesce(${s.categoryId}, ${t.categoryId})`),
    )
    .where(
      and(
        eq(r.contactId, side.contactId),
        eq(r.direction, which.direction),
        ...which.conditions,
        or(
          sql`${r.amountCents} > ${paid} + ${r.forgivenCents}`,
          gte(r.createdAt, side.acceptedAt),
        ),
      ),
    )
}

/**
 * Shares the user's `i_owe` items towards a linked contact (« X a payé
 * pour moi », #705) that are not a claim's side yet. The other answers
 * them in « On me doit ».
 */
async function shareNewDebts(run: Run, side: Side): Promise<void> {
  const r = receivablesTable
  const rows = await openShares(run.tx, side, {
    direction: 'i_owe',
    conditions: [
      // A part of an income the owner shares (#950) has no bill on their
      // side to link: kept to himself for now.
      isNotNull(transactionsTable.paidByContactId),
      sql`not exists (select 1 from ${sharedClaimsTable} c where c.to_receivable_id = ${r.id})`,
    ],
  })
  if (rows.length === 0) return
  await run.tx.insert(sharedClaimsTable).values(
    rows.map((row) => ({
      linkId: side.linkId,
      notedBy: 'debtor' as const,
      fromUserId: side.otherId,
      toUserId: run.me,
      toReceivableId: row.id,
      title: sealShared(side.linkId, TITLE, row.categoryName ?? DEFAULT_TITLE),
      bookedOn: row.bookingDate,
      amountCents: row.amountCents,
    })),
  )
}

/**
 * Shares the user's `owed_to_me` shares with a linked contact that have no
 * claim yet.
 */
async function shareNew(tx: Tx, side: Side): Promise<void> {
  const rows = await openShares(tx, side, {
    direction: 'owed_to_me',
    conditions: [
      sql`not exists (select 1 from ${sharedClaimsTable} c where c.from_receivable_id = ${receivablesTable.id})`,
    ],
  })
  if (rows.length === 0) return
  await tx.insert(sharedClaimsTable).values(
    rows.map((row) => ({
      linkId: side.linkId,
      toUserId: side.otherId,
      fromReceivableId: row.id,
      title: sealShared(side.linkId, TITLE, row.categoryName ?? DEFAULT_TITLE),
      bookedOn: row.bookingDate,
      amountCents: row.amountCents,
    })),
  )
}

/** A claim's day and amount, as its noter's own share now has them. */
function publishedFigures(own: Settled, claim: Claim): ClaimChanges {
  const set: ClaimChanges = {}
  if (own.amountCents !== claim.amountCents) {
    set.amountCents = own.amountCents
    set.state = 'new'
    set.disputeNote = null
  }
  if (own.bookingDate !== claim.bookedOn) set.bookedOn = own.bookingDate
  return set
}

/** What the creditor received or let go, published on their claim. */
function publishedSettlement(own: Settled, claim: Claim): ClaimChanges {
  const set: ClaimChanges = {}
  if (own.realCents !== claim.fromRepaidCents) {
    set.fromRepaidCents = own.realCents
  }
  if (own.forgivenCents !== claim.fromForgivenCents) {
    set.fromForgivenCents = own.forgivenCents
  }
  return set
}

/** Writes `set` on a claim, when it changes anything. */
async function updateClaim(
  tx: Tx,
  claimId: string,
  set: ClaimChanges,
): Promise<void> {
  if (Object.keys(set).length === 0) return
  await tx
    .update(sharedClaimsTable)
    .set(set)
    .where(eq(sharedClaimsTable.id, claimId))
}

/** The claims the user noted: publish their side, mirror the other's. */
async function syncNoted(run: Run): Promise<void> {
  const { tx, me } = run
  const c = sharedClaimsTable
  const claims = await tx
    .select()
    .from(c)
    .where(
      or(
        and(
          eq(c.notedBy, 'creditor'),
          eq(c.fromUserId, me),
          isNotNull(c.fromReceivableId),
        ),
        and(
          eq(c.notedBy, 'debtor'),
          eq(c.toUserId, me),
          isNotNull(c.toReceivableId),
        ),
      ),
    )
  for (const claim of claims) {
    if (claim.notedBy === 'debtor') {
      await syncNotedDebt(run, claim)
      continue
    }
    const own = await settledOn(tx, claim.fromReceivableId!)
    if (!own) continue
    const set = {
      ...publishedFigures(own, claim),
      ...publishedSettlement(own, claim),
    }
    // Mirrored first: what is published never counts what came from them.
    await setMirrored(run, own, mirroredOf(own, claim.toRepaidCents))
    await updateClaim(tx, claim.id, set)
  }
}

/**
 * A claim the user noted as owed by them (#705): publish its day, amount
 * and what they repaid; mirror what the creditor received or let go.
 */
async function syncNotedDebt(run: Run, claim: Claim): Promise<void> {
  const own = await settledOn(run.tx, claim.toReceivableId!)
  if (!own) return
  const set = publishedFigures(own, claim)
  const room = own.amountCents - own.realCents
  const forgiven = Math.max(0, Math.min(claim.fromForgivenCents, room))
  const mirrored = Math.max(
    0,
    Math.min(claim.fromRepaidCents - own.realCents, room - forgiven),
  )
  // Lowered first, raised last: the share is never exceeded.
  if (mirrored < own.mirroredCents) await setMirrored(run, own, mirrored)
  if (forgiven !== own.forgivenCents) await setForgiven(run, own, forgiven)
  if (mirrored > own.mirroredCents) await setMirrored(run, own, mirrored)
  if (own.realCents !== claim.toRepaidCents) set.toRepaidCents = own.realCents
  await updateClaim(run.tx, claim.id, set)
}

/**
 * The claims noted for the user as owed to them (#705): once they linked
 * one to an expense, it follows the amount (or goes back to « à relier »
 * when it no longer fits), mirrors what the other repaid and publishes
 * what the user received or let go. Removed by the other: gone here too
 * unless settled.
 */
async function syncCredited(run: Run): Promise<void> {
  const c = sharedClaimsTable
  const claims = await run.tx
    .select()
    .from(c)
    .where(and(eq(c.notedBy, 'debtor'), eq(c.fromUserId, run.me)))
  for (const claim of claims) await syncCreditedClaim(run, claim)
}

/** One claim noted for the user as owed to them: see `syncCredited`. */
async function syncCreditedClaim(run: Run, claim: Claim): Promise<void> {
  const { tx } = run
  const c = sharedClaimsTable
  if (claim.fromReceivableId === null) {
    if (claim.toReceivableId === null) {
      await tx.delete(c).where(eq(c.id, claim.id))
    } else if (claim.fromRepaidCents !== 0 || claim.fromForgivenCents !== 0) {
      await tx
        .update(c)
        .set({ fromRepaidCents: 0, fromForgivenCents: 0 })
        .where(eq(c.id, claim.id))
    }
    return
  }
  const own = await settledOn(tx, claim.fromReceivableId)
  if (!own) return
  if (claim.toReceivableId === null) {
    if (own.realCents + own.forgivenCents === 0) {
      await unlinkShare(run, claim.id, own)
      await tx.delete(c).where(eq(c.id, claim.id))
    }
    return
  }
  if (own.amountCents !== claim.amountCents) {
    if (!(await followCreditedAmount(run, claim, own))) return
  }
  await setMirrored(run, own, mirroredOf(own, claim.toRepaidCents))
  await updateClaim(tx, claim.id, publishedSettlement(own, claim))
}

/**
 * The share follows the claim's new amount when it still fits on its
 * expense; else it goes back to « à relier », unless repaid here. Whether
 * it followed.
 */
async function followCreditedAmount(
  run: Run,
  claim: Claim,
  own: Settled,
): Promise<boolean> {
  const { tx } = run
  const fits =
    claim.amountCents >= own.realCents &&
    claim.amountCents - own.amountCents <= (await roomOn(tx, own.transactionId))
  if (!fits) {
    if (own.realCents === 0) {
      await setForgiven(run, own, 0)
      await unlinkShare(run, claim.id, own)
      await tx
        .update(sharedClaimsTable)
        .set({ fromRepaidCents: 0, fromForgivenCents: 0 })
        .where(eq(sharedClaimsTable.id, claim.id))
    }
    return false
  }
  await setMirrored(run, own, 0)
  const forgiven = Math.min(
    own.forgivenCents,
    claim.amountCents - own.realCents,
  )
  if (forgiven !== own.forgivenCents) await setForgiven(run, own, forgiven)
  await tx
    .update(receivablesTable)
    .set({ amountCents: claim.amountCents })
    .where(eq(receivablesTable.id, own.receivableId))
  own.amountCents = claim.amountCents
  return true
}

/** The user's share of a claim goes; the claim waits to be linked again. */
async function unlinkShare(
  run: Run,
  claimId: string,
  own: Settled,
): Promise<void> {
  await setMirrored(run, own, 0)
  await run.tx
    .update(sharedClaimsTable)
    .set({ fromReceivableId: null })
    .where(eq(sharedClaimsTable.id, claimId))
  await run.tx
    .delete(receivablesTable)
    .where(eq(receivablesTable.id, own.receivableId))
}

/** What is left on an expense for more shares (unsplit expenses only). */
async function roomOn(tx: Tx, transactionId: string): Promise<number> {
  const [row] = await tx.execute<{ room: string }>(
    sql`select (-t.amount_cents
      - coalesce((select sum(r.amount_cents) from ${receivablesTable} r where r.transaction_id = t.id and r.direction = 'owed_to_me'), 0)
      - coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.transaction_id = t.id), 0))::bigint as room
      from ${transactionsTable} t where t.id = ${transactionId}`,
  )
  return Number(row?.room ?? 0)
}

/** The claims the user owes: write, follow and mirror their side. */
async function syncOwed(
  run: Run,
  contactOf: ReadonlyMap<string, string>,
): Promise<void> {
  const claims = await run.tx
    .select()
    .from(sharedClaimsTable)
    .where(
      and(
        eq(sharedClaimsTable.notedBy, 'creditor'),
        eq(sharedClaimsTable.toUserId, run.me),
      ),
    )
  for (const claim of claims) {
    if (claim.toReceivableId === null) {
      if (claim.fromReceivableId === null) {
        await run.tx
          .delete(sharedClaimsTable)
          .where(eq(sharedClaimsTable.id, claim.id))
        continue
      }
      const contactId = contactOf.get(claim.linkId)
      if (!contactId) continue
      claim.toReceivableId = await writeOwedSide(run.tx, claim, contactId)
    }
    await followOwedClaim(run, claim, claim.toReceivableId)
  }
}

/**
 * Writes the user's side of a claim they owe: a manual expense without
 * account paid by their contact, with its `i_owe` receivable. Its id.
 */
async function writeOwedSide(
  tx: Tx,
  claim: Claim,
  contactId: string,
): Promise<string> {
  const [expense] = await tx
    .insert(transactionsTable)
    .values({
      accountId: null,
      paidByContactId: contactId,
      bookingDate: claim.bookedOn,
      amountCents: -claim.amountCents,
      rawLabel: claim.title,
      kind: 'expense',
      categoryId: null,
      needsReview: true,
      manual: true,
      dedupeHash: `manual:${randomUUID()}`,
    })
    .returning({ id: transactionsTable.id })
  const [owed] = await tx
    .insert(receivablesTable)
    .values({
      direction: 'i_owe',
      transactionId: expense.id,
      contactId,
      amountCents: claim.amountCents,
    })
    .returning({ id: receivablesTable.id })
  await tx
    .update(sharedClaimsTable)
    .set({ toReceivableId: owed.id })
    .where(eq(sharedClaimsTable.id, claim.id))
  return owed.id
}

/** Removed by the one who noted it: gone here too unless settled. */
async function dropOwedSide(tx: Tx, claim: Claim, own: Settled): Promise<void> {
  if (own.realCents + own.mirroredCents + own.forgivenCents !== 0) return
  await tx
    .update(sharedClaimsTable)
    .set({ toReceivableId: null })
    .where(eq(sharedClaimsTable.id, claim.id))
  await tx
    .delete(transactionsTable)
    .where(eq(transactionsTable.id, own.transactionId))
  await tx.delete(sharedClaimsTable).where(eq(sharedClaimsTable.id, claim.id))
}

/**
 * One claim the user owes follows the other side's figures, within what
 * this side holds: the amount (never below its own repayments), the part
 * let go, the mirrored repayments. Lowered first, raised last: the share
 * is never exceeded.
 */
async function followOwedClaim(
  run: Run,
  claim: Claim,
  receivableId: string,
): Promise<void> {
  const { tx } = run
  const own = await settledOn(tx, receivableId)
  if (!own) return
  if (claim.fromReceivableId === null) return dropOwedSide(tx, claim, own)
  const amount =
    claim.amountCents >= own.realCents ? claim.amountCents : own.amountCents
  const forgiven = Math.max(
    0,
    Math.min(claim.fromForgivenCents, amount - own.realCents),
  )
  const mirrored = Math.max(
    0,
    Math.min(
      claim.fromRepaidCents - own.realCents,
      amount - own.realCents - forgiven,
    ),
  )
  if (mirrored < own.mirroredCents) await setMirrored(run, own, mirrored)
  if (forgiven < own.forgivenCents) await setForgiven(run, own, forgiven)
  if (amount !== own.amountCents) {
    await tx
      .update(transactionsTable)
      .set({ amountCents: -amount, bookingDate: claim.bookedOn })
      .where(eq(transactionsTable.id, own.transactionId))
    await tx
      .update(receivablesTable)
      .set({ amountCents: amount })
      .where(eq(receivablesTable.id, receivableId))
    own.amountCents = amount
  }
  if (forgiven > own.forgivenCents) await setForgiven(run, own, forgiven)
  if (mirrored > own.mirroredCents) await setMirrored(run, own, mirrored)
  const published = Math.min(own.realCents, claim.amountCents)
  if (published !== claim.toRepaidCents) {
    await updateClaim(tx, claim.id, { toRepaidCents: published })
  }
}
