import { BadRequestException } from '@nestjs/common'
import type { AccountsService } from '#/accounts'
import type { AccountType } from '#/database/schema/domain-enums'
import type { Executor } from './positions.repository'
import { takesPositions } from './valuation'

const POSITIONS_ONLY_MESSAGE =
  'Only a PEA or a compte-titres holds security positions'

export function assertPositionAccount(account: { type: AccountType }) {
  if (!takesPositions(account)) {
    throw new BadRequestException(POSITIONS_ONLY_MESSAGE)
  }
}

/** The account whose lines or prices are about to change: not archived. */
export async function writablePositionAccount(
  accounts: AccountsService,
  tx: Executor,
  accountId: string,
) {
  const account = await accounts.findOne(accountId, tx)
  if (account.archivedAt) {
    throw new BadRequestException('Cannot change an archived account')
  }
  assertPositionAccount(account)
  return account
}
