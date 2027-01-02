import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FileUpIcon, RepeatIcon } from 'lucide-react'
import type { AccountDto, BalanceHistoryDto } from '#/api/types.gen'
import {
  importsNeedCare,
  importsSummary,
  recurringDebitsSummary,
} from '@capi/shared/account-page'
import { importsQuery } from '#/components/import'
import { useRecurringList } from '#/components/subscriptions'
import { useSourceDetail } from '#/components/account-source'
import { isBankAccount } from '#/lib/queries'
import {
  AccountEnvelopesCardIfOn,
  useSplitKeyDetail,
} from '#/components/envelopes'
import { ROUTES } from '#/lib/routes'
import {
  AccountDetails,
  balanceHistoryQuery,
  monthFlowsQuery,
} from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { BalanceCard } from './CashBalanceCard'
import { LatestTransactions } from './LatestTransactions'
import { SavingsInterest } from './SavingsInterest'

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
 * months, a savings account's interest (#2001), its envelopes, its latest transactions (#1547, the same order as
 * in the app); then « Plus d’informations » (#447): the split key of its
 * envelopes, its source, its imports and the recurring debits paid from it, each a way to its page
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
  const source = useSourceDetail(account, writable)
  const bank = isBankAccount(account)
  const splitKey = useSplitKeyDetail(account.id, writable && bank)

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
      <SavingsInterest account={account} writable={writable} today={today} />
      {/* Envelopes (#430): what the balance holds for each goal. */}
      {bank && (
        <AccountEnvelopesCardIfOn accountId={account.id} writable={writable} />
      )}
      <LatestTransactions
        account={account}
        writable={writable}
        onImport={onImport}
        onAdd={onAddTransaction}
      />
      <AccountDetails
        items={[
          splitKey.detail,
          source.detail,
          importsDetail,
          recurringDetail,
          ...(details ?? []),
        ]}
      />
      {splitKey.panel}
      {source.panel}
    </>
  )
}

interface ImportsDetailInput {
  accountId: string
  writable: boolean
  history: BalanceHistoryDto | undefined
  today: string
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
    summary: imports.isPending
      ? undefined
      : importsSummary(history, input.today, mine),
    warning: importsNeedCare(history, mine),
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
  const summary = recurringDebitsSummary(recurring.data ?? [], accountId)
  if (summary === null) return null
  return {
    id: 'recurring',
    icon: RepeatIcon,
    label: 'Abonnements',
    summary,
    link: <Link to={ROUTES.subscriptions} search={{ account: accountId }} />,
  }
}
