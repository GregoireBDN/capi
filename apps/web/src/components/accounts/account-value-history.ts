import type { ReactNode } from 'react'
import type {
  AccountDto,
  AccountPerformanceDto,
  SnapshotDto,
} from '#/api/types.gen'
import { valueHistoryKind } from '@capi/shared/account-values'
import { valueHistoryDetail } from './ValueHistory'

/**
 * An account's typed values as a row of « Plus d’informations » (#420,
 * #447): an investment's values, a « Solde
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
    statements?: ReadonlyMap<string, string>
  },
) {
  const kind = valueHistoryKind(account)
  if (kind === null) return null
  return valueHistoryDetail({
    kind,
    snapshots: performance.snapshots,
    statements: handlers.statements,
    editor: handlers.editor,
  })
}
