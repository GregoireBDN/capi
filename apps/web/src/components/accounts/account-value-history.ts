import type { ReactNode } from 'react'
import type {
  AccountDto,
  AccountPerformanceDto,
  SnapshotDto,
} from '#/api/types.gen'
import { isInvestmentType } from '@capi/shared/accounts'
import { valueHistoryDetail } from './ValueHistory'

/**
 * An account's typed values as a row of « Plus d’informations » (#420,
 * #447): an investment's values with their invested amount, a « Solde
 * seul » account's balances, a bank account's statement balances, a
 * meal-voucher card's corrections. A crypto account's are computed every
 * day, never typed (#366), and a gift card has none (#941). The handlers
 * are absent when the account can't be changed (archived).
 */
export function accountValueHistory(
  account: AccountDto,
  performance: AccountPerformanceDto,
  handlers: {
    editor?: (back: () => void, snapshot?: SnapshotDto) => ReactNode
    onPaste?: () => void
  },
) {
  if (account.type === 'crypto' || account.type === 'gift_card') return null
  const investment = isInvestmentType(account.type)
  const mealVoucher = account.type === 'meal_voucher'
  return valueHistoryDetail({
    kind: account.balanceOnly
      ? 'balances'
      : investment || mealVoucher
        ? 'values'
        : 'statements',
    snapshots: performance.snapshots,
    withContributions: investment,
    invested: investment
      ? new Map(
          performance.contributionsHistory.map((p) => [
            p.date,
            p.contributionsCents,
          ]),
        )
      : undefined,
    editor: handlers.editor,
    onPaste: mealVoucher ? undefined : handlers.onPaste,
  })
}
