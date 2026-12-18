import type { AccountWithBalance } from '#/accounts'
import type { MonthCloseDto } from './dto/month-close.dto'

type CloseInvestmentsDto = MonthCloseDto['investments']

/**
 * The month close's values step: the values typed by hand that are missing
 * at the month end (investments and « Solde seul » balances, #775), and the
 * investments whose month end is estimated (#939), which never block it.
 */
export function closeInvestments(
  missing: readonly CloseInvestmentsDto['accounts'][number][],
  atEnd: readonly AccountWithBalance[],
  end: string,
): CloseInvestmentsDto {
  return {
    accounts: missing.filter(
      (account) => account.group === 'investments' || account.balanceOnly,
    ),
    estimated: atEnd.flatMap((account) =>
      account.balanceEstimated && account.balanceDate === end
        ? [
            {
              id: account.id,
              name: account.name,
              type: account.type,
              valueCents: account.balanceCents ?? 0,
            },
          ]
        : [],
    ),
  }
}
