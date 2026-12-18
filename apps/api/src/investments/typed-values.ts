import { BadRequestException, NotFoundException } from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import type { AccountType } from '#/database/schema/domain-enums'
import type { SnapshotDto, UpsertSnapshotDto } from './dto/snapshot.dto'
import { refreshEstimates } from './estimates'
import {
  COMPUTED_VALUE_MESSAGE,
  type Db,
  ESTIMATED_VALUE_MESSAGE,
  LINES_VALUE_MESSAGE,
  s,
  SNAPSHOT_COLUMNS,
  toDto,
  type Tx,
} from './snapshot-store'

/**
 * Creates or replaces the value typed for a day, in `tx`: it wins its day
 * over a PEA's computed one (ADR 0006) and an estimate (#939), and the month
 * ends after it are estimated from it. The account was checked before.
 */
export async function writeTypedValue(
  tx: Tx,
  {
    accountId,
    date,
    dto,
    now,
  }: {
    accountId: string
    date: string
    dto: UpsertSnapshotDto
    now: Date
  },
): Promise<SnapshotDto> {
  const values = {
    valueCents: dto.valueCents,
    contributionsCents: dto.contributionsCents ?? null,
    note: dto.note ?? null,
  }
  const [snapshot] = await tx
    .insert(s)
    .values({ accountId, date, ...values })
    .onConflictDoUpdate({
      target: [s.accountId, s.date],
      set: { ...values, source: 'typed', updatedAt: now },
    })
    .returning(SNAPSHOT_COLUMNS)
  await refreshEstimates(tx, parisToday(now), [accountId])
  return toDto(snapshot)
}

/**
 * Deletes the value typed for a day of a writable account: a computed or
 * estimated one is refused (typing a value of that day replaces it). The
 * lines value the day again (`revalue`), and the month ends after are
 * estimated again.
 */
export async function deleteTypedValue(
  db: Db,
  account: { id: string; type: AccountType },
  {
    date,
    now,
    revalue,
  }: {
    date: string
    now: Date
    /** A PEA's lines value the day again (ADR 0006). */
    revalue?: (tx: Tx) => Promise<unknown>
  },
): Promise<void> {
  const [existing] = await db
    .select({ source: s.source })
    .from(s)
    .where(and(eq(s.accountId, account.id), eq(s.date, date)))
  if (!existing) throw new NotFoundException('No snapshot on that date')
  if (existing.source !== 'typed') {
    throw new BadRequestException(
      existing.source === 'estimated'
        ? ESTIMATED_VALUE_MESSAGE
        : account.type === 'crypto'
          ? COMPUTED_VALUE_MESSAGE
          : LINES_VALUE_MESSAGE,
    )
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(s)
      .where(
        and(
          eq(s.accountId, account.id),
          eq(s.date, date),
          eq(s.source, 'typed'),
        ),
      )
    await revalue?.(tx)
    await refreshEstimates(tx, parisToday(now), [account.id])
  })
}
