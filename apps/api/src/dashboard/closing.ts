import { eq } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import {
  BANK_ACCOUNT_TYPES,
  TRANSACTIONAL_ACCOUNT_TYPES,
} from '#/database/schema/domain-enums'
import { monthClosesTable, type SelectAccount } from '#/database/schema'
import type { ReviewMissingAccountDto } from './dto/review.dto'

/** An account and the day of its latest balance (`AccountsService.list`). */
type DatedAccount = SelectAccount & { balanceDate: string | null }

const isOf = (types: readonly string[], account: DatedAccount) =>
  types.includes(account.type)

/**
 * The accounts not updated up to `end`, the last day of a month: what the
 * month review and « À faire » ask for before closing it.
 */
export function missingAccounts(
  accounts: readonly DatedAccount[],
  {
    end,
    coverage,
    imports,
  }: {
    end: string
    /** The latest bank data of each account. */
    coverage: ReadonlyMap<string, string | null>
    /** The day each account was last imported. */
    imports: ReadonlyMap<string, string>
  },
): ReviewMissingAccountDto[] {
  return accounts.flatMap((account) => {
    const transactional = isOf(TRANSACTIONAL_ACCOUNT_TYPES, account)
    // A meal-voucher card is entered by hand: nothing to import (#298).
    if (transactional && !isOf(BANK_ACCOUNT_TYPES, account)) return []
    // A crypto account's month end is computed by its daily close (#366):
    // nothing to type.
    if (account.type === 'crypto') return []
    // A « Solde seul » account is up to date by its typed balance (#775).
    const cash = transactional && !account.balanceOnly
    const lastDate = cash
      ? (coverage.get(account.id) ?? null)
      : account.balanceDate
    const importedAfter = (imports.get(account.id) ?? '') > end
    const upToDate =
      (lastDate !== null && lastDate >= end) || (cash && importedAfter)
    return upToDate
      ? []
      : [
          {
            id: account.id,
            name: account.name,
            type: account.type,
            group: transactional ? 'cash' : 'investments',
            lastDate,
            balanceOnly: account.balanceOnly,
          },
        ]
  })
}

/** When `month` was closed; null while it is open. */
export async function monthClosedAt(
  executor: Pick<DatabaseService['db'], 'select'>,
  month: string,
): Promise<Date | null> {
  const [row] = await executor
    .select({ closedAt: monthClosesTable.closedAt })
    .from(monthClosesTable)
    .where(eq(monthClosesTable.month, month))
    .limit(1)
  return row?.closedAt ?? null
}
