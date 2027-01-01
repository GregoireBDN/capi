import { BadRequestException } from '@nestjs/common'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { releaseCategoryShares } from '#/database/category-share-release'
import type * as schema from '#/database/schema'
import type {
  MoneyDirection,
  UpdateManualTransactionDto,
} from './dto/manual-transaction.dto'
import { assertCarries } from './owed-guards'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export function signed(amountCents: number, direction: MoneyDirection): number {
  return direction === 'in' ? amountCents : -amountCents
}

/**
 * The amount of a manual row as changed: refused on a split one, and when
 * what is shared or repaid by hand no longer fits in it. The shares its
 * category made follow it (#1879): taken back here, made again after.
 */
export async function newAmount(
  tx: Tx,
  current: {
    id: string
    amountCents: number
    split: boolean
    paidByContactId: string | null
  },
  dto: Pick<UpdateManualTransactionDto, 'amountCents' | 'direction'>,
): Promise<number> {
  const magnitude = dto.amountCents ?? Math.abs(current.amountCents)
  const direction = dto.direction ?? (current.amountCents > 0 ? 'in' : 'out')
  const amountCents = signed(magnitude, direction)
  if (amountCents === current.amountCents) return amountCents
  if (current.split) {
    throw new BadRequestException(
      'The transaction is split: remove the split before changing its amount',
    )
  }
  if (current.paidByContactId === null) {
    await releaseCategoryShares(tx, [current.id])
    await assertCarries(tx, current.id, amountCents)
  }
  return amountCents
}
