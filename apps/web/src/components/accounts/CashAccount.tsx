import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FileUpIcon, RepeatIcon } from 'lucide-react'
import type {
  AccountDto,
  BalanceHistoryDto,
  ImportSummaryDto,
  RecurringItemDto,
} from '#/api/types.gen'
import { importsQuery } from '#/components/import'
import { useRecurringList } from '#/components/subscriptions'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { plural } from '@capi/shared/plural'
import { isBankAccount } from '#/lib/queries'
import { AccountEnvelopesCardIfOn } from '#/components/envelopes'
import { ROUTES } from '#/lib/routes'
import {
  AccountDetails,
  balanceHistoryQuery,
  monthFlowsQuery,
} from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { BalanceCard } from './CashBalanceCard'
import { LatestTransactions } from './LatestTransactions'

interface CashAccountProps {
  account: AccountDto
  writable: boolean
  today: string
  onImport: () => void
  onAddTransaction: () => void
  /** More rows of « Plus d’informations » (its statement balances). */
  details?: (AccountDetail | null)[]
}

/**
 * A checking or savings account (#293): where it stands and whether it is
 * up to date (balance, freshness, the month's flows), its balance over 12
 * months, its latest transactions; then « Plus d’informations » (#447):
 * its imports and the recurring debits paid from it, each a way to its page
 * (#1277), and its statement balances (#420) on a screen of their own.
 * One column at every width (the owner's choice: full-width strips read
 * top to bottom, as on the dashboard).
 */
export function CashAccount({
  account,
  writable,
  today,
  onImport,
  onAddTransaction,
  details,
}: CashAccountProps) {
  const history = useQuery(balanceHistoryQuery(account.id))
  const flows = useQuery(monthFlowsQuery(account.id))
  const importsDetail = useImportsDetail({
    accountId: account.id,
    writable,
    history: history.data,
    today,
  })
  const recurringDetail = useRecurringDebitsDetail(account.id)

  return (
    <>
      <BalanceCard
        account={account}
        writable={writable}
        today={today}
        history={history.data}
        flows={flows.data}
        loading={history.isPending || flows.isPending}
        onImport={onImport}
        onAddTransaction={onAddTransaction}
      />
      {/* Envelopes (#430): what the balance holds for each goal. */}
      {isBankAccount(account) && (
        <AccountEnvelopesCardIfOn accountId={account.id} writable={writable} />
      )}
      <LatestTransactions
        account={account}
        writable={writable}
        onImport={onImport}
      />
      <AccountDetails
        items={[importsDetail, recurringDetail, ...(details ?? [])]}
      />
    </>
  )
}

interface ImportsDetailInput {
  accountId: string
  writable: boolean
  history: BalanceHistoryDto | undefined
  today: string
}

/** What the « Relevés » row says, most pressing first. */
function importsSummary(
  { history, today }: ImportsDetailInput,
  mine: readonly ImportSummaryDto[],
): string {
  const pending = mine.filter((item) => item.status === 'pending').length
  if (pending > 0)
    return plural(pending, 'import à valider', 'imports à valider')
  const gaps = history?.gaps.length ?? 0
  if (gaps > 0) return plural(gaps, 'écart de solde', 'écarts de solde')
  if (mine.length === 0) return 'aucun'
  return history?.to
    ? `à jour au ${formatShortDay(history.to, today.slice(0, 4))}`
    : plural(mine.length, 'import')
}

/**
 * The way to the account's imports and running-balance gaps on Relevés
 * (#1277), a row of « Plus d’informations » (#447) said in amber while an
 * import waits or a gap shows. How far the data goes is in the balance card.
 */
function useImportsDetail(input: ImportsDetailInput): AccountDetail | null {
  const { accountId, writable, history } = input
  const imports = useQuery(importsQuery)
  const mine = (imports.data ?? []).filter(
    (item) => item.accountId === accountId,
  )
  if (!writable && !imports.isPending && mine.length === 0) return null
  return {
    id: 'imports',
    icon: FileUpIcon,
    label: 'Relevés',
    summary: imports.isPending ? undefined : importsSummary(input, mine),
    warning:
      mine.some((item) => item.status === 'pending') ||
      (history?.gaps.length ?? 0) > 0,
    link: <Link to={ROUTES.import} search={{ account: accountId }} />,
  }
}

/**
 * The way to the confirmed recurring debits paid from the account, not
 * cancelled, on Abonnements filtered on it (#1277): a row of « Plus
 * d’informations » (#447), absent while there is none. Its monthly cost is
 * the owner's part (#359), like the page's total.
 */
function useRecurringDebitsDetail(accountId: string): AccountDetail | null {
  const recurring = useRecurringList()
  const items = (recurring.data ?? []).filter(
    (item: RecurringItemDto) =>
      item.accountId === accountId &&
      item.status === 'confirmed' &&
      item.direction === 'debit' &&
      !item.ended,
  )
  if (items.length === 0) return null
  const yearly = items
    .filter((item) => item.active)
    .reduce((sum, item) => sum + item.ownYearlyCostCents, 0)
  return {
    id: 'recurring',
    icon: RepeatIcon,
    label: 'Abonnements',
    summary: `${items.length} · ${formatCents(Math.round(yearly / 12))} / mois`,
    link: <Link to={ROUTES.subscriptions} search={{ account: accountId }} />,
  }
}
