import { Button, Card, CardContent, EmptyState, Skeleton } from '@capi/ui'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRightIcon,
  ChevronRightIcon,
  FileUpIcon,
  RepeatIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import type {
  AccountDto,
  BalanceHistoryDto,
  ImportSummaryDto,
  RecurringItemDto,
} from '#/api/types.gen'
import { DashboardCardHeader, SeeLink } from '#/components/shared'
import { importsQuery } from '#/components/import'
import {
  formatAmountPerPeriod,
  useRecurringList,
} from '#/components/subscriptions'
import {
  transactionListQuery,
  RuleFromCorrectionDialog,
  RuleOfferBanner,
  TransactionRow,
  useTransactionActions,
} from '#/components/transactions'
import { formatCents } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { plural } from '#/lib/plural'
import { categoriesQuery, isBankAccount } from '#/lib/queries'
import { AccountEnvelopesCardIfOn } from '#/components/envelopes'
import { ROUTES } from '#/lib/routes'
import {
  AccountDetails,
  balanceHistoryQuery,
  monthFlowsQuery,
} from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { todayInParis } from '#/components/dates'
import { BalanceCard, BalanceChart, signed } from './CashBalanceCard'

/** Latest transactions listed on the page. */
export const LATEST_TRANSACTIONS = 8
/** Latest imports listed on the page. */
const LATEST_IMPORTS = 3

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
 * its imports and running-balance gaps, the recurring debits paid from it
 * and its statement balances (#420), each on a screen of its own.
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
    onImport,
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
      {history.data && <BalanceChart history={history.data} today={today} />}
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

/* ------------------------------------------------------------------------ */

/** The latest transactions, as on Opérations, edited in place. */
function LatestTransactions({
  account,
  writable,
  onImport,
}: {
  account: AccountDto
  writable: boolean
  onImport: () => void
}) {
  const categories = useQuery(categoriesQuery)
  const list = useInfiniteQuery(
    transactionListQuery({ accountId: account.id }, 'date_desc'),
  )
  const categoryList = categories.data ?? []
  const actions = useTransactionActions(categoryList)
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false)
  const items = (list.data?.pages[0]?.items ?? []).slice(0, LATEST_TRANSACTIONS)
  const total = list.data?.pages[0]?.total ?? 0

  return (
    <Card
      role="region"
      className="min-w-0"
      aria-labelledby="account-latest-title"
    >
      <DashboardCardHeader
        id="account-latest-title"
        title="Dernières opérations"
        link={
          total > 0
            ? {
                label: 'Tout voir',
                to: ROUTES.transactions,
                search: { account: account.id },
              }
            : undefined
        }
      />
      <CardContent className="@container">
        {list.isPending ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : list.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-destructive">
              Impossible de charger les opérations.
            </p>
            <Button
              size="sm"
              outline
              variant="secondary"
              onClick={() => void list.refetch()}
            >
              Réessayer
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<ArrowLeftRightIcon />}
            title="Pas encore d’opération"
            actions={
              writable && (
                <Button iconStart={<FileUpIcon />} onClick={onImport}>
                  Importer un relevé
                </Button>
              )
            }
          />
        ) : (
          <div className="space-y-3">
            {actions.offer && (
              <RuleOfferBanner
                offer={actions.offer}
                onCreateRule={() => setRuleDialogOpen(true)}
                onDismiss={() => actions.setOffer(null)}
              />
            )}
            <ul className="-mx-3 space-y-1" aria-label="Dernières opérations">
              {items.map((item) => (
                <TransactionRow
                  key={item.id}
                  item={item}
                  categories={categoryList}
                  showDate
                  showAccount={false}
                  onChange={(changes) => void actions.update(item, changes)}
                  onUpdateManual={(changes) =>
                    actions.updateManual(item, changes)
                  }
                  onSave={(edit) => actions.saveEdit(item, edit)}
                />
              ))}
            </ul>
          </div>
        )}
      </CardContent>
      {actions.offer && (
        <RuleFromCorrectionDialog
          open={ruleDialogOpen}
          onOpenChange={setRuleDialogOpen}
          transaction={actions.offer.transaction}
          category={actions.offer.category}
          onCreated={({ updated }) => actions.onRuleCreated(updated)}
        />
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------------ */

/** "1er oct. – 31 oct." from a statement's period. */
function importPeriod(item: ImportSummaryDto, year: string): string | null {
  if (item.periodEnd === null) return null
  const end = formatShortDay(item.periodEnd, year)
  return item.periodStart === null
    ? `jusqu’au ${end}`
    : `${formatShortDay(item.periodStart, year)} – ${end}`
}

/**
 * The latest imports of the account (pending ones to validate first) and
 * the running-balance gaps of the last 12 months, a row of « Plus
 * d’informations » (#447) said in amber while an import waits or a gap
 * shows. How far the data goes is in the balance card.
 */
function useImportsDetail({
  accountId,
  writable,
  history,
  today,
  onImport,
}: {
  accountId: string
  writable: boolean
  history: BalanceHistoryDto | undefined
  today: string
  onImport: () => void
}): AccountDetail | null {
  const imports = useQuery(importsQuery)
  const year = today.slice(0, 4)
  const mine = (imports.data ?? []).filter(
    (item) => item.accountId === accountId,
  )
  const pending = mine.filter((item) => item.status === 'pending')
  // Latest statements first (imports made the same day come in any order).
  const committed = mine
    .filter((item) => item.status === 'committed')
    .sort((a, b) => (b.periodEnd ?? '').localeCompare(a.periodEnd ?? ''))
    .slice(0, LATEST_IMPORTS)
  const gaps = history?.gaps ?? []

  if (!writable && !imports.isPending && mine.length === 0) return null
  const summary = imports.isPending
    ? undefined
    : pending.length > 0
      ? plural(pending.length, 'import à valider', 'imports à valider')
      : gaps.length > 0
        ? plural(gaps.length, 'écart de solde', 'écarts de solde')
        : mine.length === 0
          ? 'aucun'
          : history?.to
            ? `à jour au ${formatShortDay(history.to, year)}`
            : plural(committed.length, 'import')
  return {
    id: 'imports',
    icon: FileUpIcon,
    label: 'Imports',
    summary,
    warning: pending.length > 0 || gaps.length > 0,
    content: (
      <div className="space-y-3">
        {imports.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : mine.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<FileUpIcon />}
            title="Pas encore de relevé"
            actions={
              writable && (
                <Button iconStart={<FileUpIcon />} onClick={onImport}>
                  Importer un relevé
                </Button>
              )
            }
          />
        ) : (
          <>
            {pending.length > 0 && (
              <Link
                to={ROUTES.import}
                className="bg-warning/10 text-warning-foreground dark:text-warning hover:bg-warning/15 flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
              >
                <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
                <span className="flex-1">
                  {plural(
                    pending.length,
                    'import à valider',
                    'imports à valider',
                  )}
                </span>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
              </Link>
            )}
            {committed.length > 0 && (
              <ul className="space-y-1 text-sm" aria-label="Derniers imports">
                {committed.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2"
                  >
                    <span className="min-w-[7rem] flex-1">
                      {importPeriod(item, year) ?? item.fileName}
                    </span>
                    <span className="text-muted-foreground ml-auto text-xs whitespace-nowrap">
                      {plural(item.counts.inserted, 'ajoutée', 'ajoutées')}
                      {item.committedAt &&
                        ` · le ${formatShortDay(
                          todayInParis(new Date(item.committedAt)),
                          year,
                        )}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {gaps.length > 0 ? (
          <section
            aria-label="Écarts de solde"
            className="bg-warning/10 space-y-1 rounded-lg p-3 text-sm"
          >
            <p className="text-warning-foreground dark:text-warning flex items-start gap-2 font-medium">
              <TriangleAlertIcon
                aria-hidden
                className="mt-0.5 size-4 shrink-0"
              />
              {plural(gaps.length, 'écart de solde', 'écarts de solde')}
            </p>
            <ul className="text-muted-foreground space-y-1 text-xs">
              {gaps.map((gap) => (
                <li key={`${gap.fromDate}:${gap.toDate}`}>
                  Entre le {formatShortDay(gap.fromDate, year)} et le{' '}
                  {formatShortDay(gap.toDate, year)} :{' '}
                  <span className="whitespace-nowrap tabular-nums">
                    {signed(gap.differenceCents)}
                  </span>{' '}
                  d’opérations manquantes
                </li>
              ))}
            </ul>
          </section>
        ) : (
          mine.length > 0 &&
          history?.to != null && (
            <p className="text-muted-foreground text-xs">
              Soldes continus sur 12 mois : aucune opération ne manque.
            </p>
          )
        )}
        {mine.length > 0 && (
          <SeeLink label="Tous les relevés" to={ROUTES.import} />
        )}
      </div>
    ),
  }
}

/* ------------------------------------------------------------------------ */

/**
 * Confirmed recurring debits paid from the account, not cancelled: a row of
 * « Plus d’informations » (#447), absent while there is none.
 */
function useRecurringDebitsDetail(accountId: string): AccountDetail | null {
  const recurring = useRecurringList()
  const items = (recurring.data ?? [])
    .filter(
      (item: RecurringItemDto) =>
        item.accountId === accountId &&
        item.status === 'confirmed' &&
        item.direction === 'debit' &&
        !item.ended,
    )
    .sort(
      (a, b) =>
        (a.nextExpectedDate ?? '9999').localeCompare(
          b.nextExpectedDate ?? '9999',
        ) || a.name.localeCompare(b.name),
    )
  if (items.length === 0) return null
  const monthly = items
    .filter((item) => item.active)
    .reduce((sum, item) => sum + item.monthlyEquivalentCents, 0)

  return {
    id: 'recurring',
    icon: RepeatIcon,
    label: 'Prélèvements',
    summary: `${items.length} · ${formatCents(monthly)} / mois`,
    description: `${formatCents(monthly)} / mois en moyenne.`,
    content: (
      <div className="space-y-3">
        <ul className="space-y-1 text-sm" aria-label="Prélèvements réguliers">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2"
            >
              <span className="flex min-w-[7rem] flex-1 items-center gap-2">
                <RepeatIcon
                  aria-hidden
                  className="text-muted-foreground size-3.5 shrink-0"
                />
                <span className="min-w-0 break-words">{item.name}</span>
              </span>
              <span className="ml-auto text-right whitespace-nowrap tabular-nums">
                {formatAmountPerPeriod(item)}
                {item.nextExpectedDate && (
                  <span className="text-muted-foreground block text-xs">
                    {item.active
                      ? `prévu le ${formatShortDay(item.nextExpectedDate)}`
                      : 'inactif'}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <SeeLink label="Abonnements" to={ROUTES.subscriptions} />
      </div>
    ),
  }
}
