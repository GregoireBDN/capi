import { BadRequestException } from '@nestjs/common'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { balanceSnapshotsTable, type SelectAccount } from '#/database/schema'
import { isBankAccount } from './account-types'
import type { CreateAccountDto } from './dto/account.dto'
import {
  checkGiftCardSetup,
  insertGiftCardCredit,
  isGiftCard,
} from './gift-cards'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Checks what a new account starts with before anything is written, and
 * returns whether it is followed by its balance alone (« Solde seul », #775).
 */
export function checkOpening(dto: CreateAccountDto, today: string): boolean {
  const balanceOnly = dto.balanceOnly ?? false
  if (balanceOnly && !isBankAccount(dto)) {
    throw new BadRequestException(
      'Only a checking or savings account is followed by its balance alone',
    )
  }
  checkGiftCardSetup(dto, balanceOnly, today)
  return balanceOnly
}

/**
 * Writes what a new account starts with: a gift card's credit (#941, then
 * `null`: its balance is read back) or a first typed balance at the end of
 * today (#775).
 */
export async function insertOpening(
  tx: Tx,
  opening: { account: SelectAccount; dto: CreateAccountDto; today: string },
): Promise<{ balanceCents: number | null; balanceDate: string | null } | null> {
  const { account, dto, today } = opening
  if (isGiftCard(dto)) {
    await insertGiftCardCredit(tx, opening)
    return null
  }
  if (dto.balanceCents === undefined) {
    return { balanceCents: null, balanceDate: null }
  }
  await tx.insert(balanceSnapshotsTable).values({
    accountId: account.id,
    date: today,
    valueCents: dto.balanceCents,
  })
  return { balanceCents: dto.balanceCents, balanceDate: today }
}
