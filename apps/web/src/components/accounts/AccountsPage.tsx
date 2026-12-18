import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  Skeleton,
  EmptyState,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  FileUpIcon,
  LandmarkIcon,
  PencilLineIcon,
  TrendingUpIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { AccountDto, InvestmentAccountSummaryDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { useAccountTypeShown, useModuleOn, useModuleQuery } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { AccountEditor } from './AccountEditor'
import { AddInvestmentSheet } from './AddInvestmentSheet'
import { InvestmentsHeader, InvestmentsTools } from './InvestmentsHeader'
import { formatCents } from '#/lib/money'
import { BALANCE_ONLY_STALE_AFTER_DAYS } from './BalanceOnlyAccount'
import { BalancesSheet, balanceOnlyAccounts } from './BalancesSheet'
import { daysBetween, todayInParis } from '#/components/dates'
import { AccountList } from './AccountList'
import type { AccountListItem } from './AccountList'
import { cryptoRow } from './crypto-row'
import { isInvestmentType } from './labels'
import {
  archivedAccountsQuery,
  investmentsSummaryQuery,
} from '#/components/account-core'

/** A row of the lists: investments carry their value, gain and staleness. */
function listItem(
  account: AccountDto,
  summary?: InvestmentAccountSummaryDto,
): AccountListItem {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    institution: account.institution,
    valueCents: summary ? summary.valueCents : account.balanceCents,
    valueDate: summary ? summary.valueDate : account.balanceDate,
    valueEstimated: summary
      ? summary.valueEstimated
      : account.balanceEstimated === true,
    gainCents: summary?.gainCents ?? null,
    returnRate: summary?.returnRate ?? null,
    stale: summary?.stale ?? (account.balanceOnly && balanceDue(account)),
  }
}

/** A « Solde seul » balance a month old or missing (#775). */
function balanceDue(account: AccountDto): boolean {
  return (
    account.balanceDate === null ||
    daysBetween(account.balanceDate, todayInParis()) >
      BALANCE_ONLY_STALE_AFTER_DAYS
  )
}

/** The accounts shown: one of a module off leaves, its value counts (#983). */
function shownAccounts(
  rows: AccountDto[] | undefined,
  shown: (type: string) => boolean,
): AccountDto[] {
  return (rows ?? []).filter((account) => shown(account.type))
}

/**
 * Every open account, cash apart from investments, with its value and how
 * recent it is; each opens its detail page.
 */
export function AccountsPage({
  balancesOpen = false,
  onBalancesOpenChange,
}: {
  /** « Mes soldes » (#775), opened by `?soldes=1`. */
  balancesOpen?: boolean
  onBalancesOpenChange?: (open: boolean) => void
} = {}) {
  const accounts = useQuery(accountsQuery)
  const summary = useModuleQuery('investments', investmentsSummaryQuery)
  const archived = useQuery(archivedAccountsQuery)
  const investmentsOn = useModuleOn('investments')
  const shown = useAccountTypeShown()
  const [adding, setAdding] = useState<'investment' | 'account' | null>(null)

  const list = shownAccounts(accounts.data, shown)
  const cash = list.filter((account) => !isInvestmentType(account.type))
  const investments = list.filter((account) => isInvestmentType(account.type))
  const byId = new Map(summary.data?.accounts.map((row) => [row.id, row]))
  const investmentRows = investments.map((account) =>
    listItem(account, byId.get(account.id)),
  )
  // Crypto is one row of the list, opening its page (#713).
  const crypto = cryptoRow(
    investmentRows.filter((row) => row.type === 'crypto'),
  )
  const investmentList = [
    ...investmentRows.filter((row) => row.type !== 'crypto'),
    ...(crypto ? [crypto] : []),
  ]
  const archivedShown = shownAccounts(archived.data, shown)
  const typedBalances = balanceOnlyAccounts(list)
  const sum = (items: AccountDto[]) =>
    items.reduce((total, account) => total + (account.balanceCents ?? 0), 0)

  return (
    <div className="@container space-y-6">
      <PageHeader
        // Patrimoine's first tab (#713): the tabs above it say which one.
        title="Patrimoine"
        leading={<PageTile icon={<LandmarkIcon />} />}
        actions={[
          {
            label: 'Ajouter un compte',
            icon: <LandmarkIcon />,
            primary: true,
            onSelect: () => setAdding('account'),
          },
          ...(investmentsOn
            ? [
                {
                  label: 'Ajouter un placement',
                  icon: <TrendingUpIcon />,
                  onSelect: () => setAdding('investment'),
                },
              ]
            : []),
          // « Solde seul » accounts' balances at once (#775).
          ...(typedBalances.length > 0 && onBalancesOpenChange
            ? [
                {
                  label: 'Mes soldes',
                  icon: <PencilLineIcon />,
                  onSelect: () => onBalancesOpenChange(true),
                },
              ]
            : []),
        ]}
      />
      {onBalancesOpenChange && (
        <BalancesSheet
          open={balancesOpen && typedBalances.length > 0}
          onOpenChange={onBalancesOpenChange}
          accounts={typedBalances}
        />
      )}
      <AddInvestmentSheet
        open={adding === 'investment'}
        onOpenChange={(open) => setAdding(open ? 'investment' : null)}
      />
      <AccountEditor
        open={adding === 'account'}
        onOpenChange={(open) => setAdding(open ? 'account' : null)}
      />

      {accounts.isPending && (
        <div className="space-y-3" aria-busy="true" aria-label="Chargement">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      )}

      {accounts.isError && (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger les comptes.</AlertTitle>
          <AlertDescription>
            <Button size="sm" outline onClick={() => void accounts.refetch()}>
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {accounts.isSuccess && accounts.data.length === 0 && (
        <EmptyState
          icon={<LandmarkIcon />}
          title="Pas encore de compte"
          actions={
            <Button asChild>
              <Link to={ROUTES.import}>
                <FileUpIcon aria-hidden />
                Importer un relevé
              </Link>
            </Button>
          }
        />
      )}

      {/* One column on every width (the owner, #540): accounts line by line;
          each section's title above its card (E, #1093). */}
      {cash.length > 0 && (
        <section
          aria-labelledby="accounts-cash"
          className="min-w-0 space-y-1.5"
        >
          <SectionTitle
            id="accounts-cash"
            title="Liquidités"
            end={<SectionTotal cents={sum(cash)} />}
          />
          <Card className="min-w-0 py-2">
            <CardContent className="px-2">
              <AccountList
                from="accounts"
                groups={[
                  { id: 'cash', accounts: cash.map((a) => listItem(a)) },
                ]}
              />
            </CardContent>
          </Card>
        </section>
      )}
      {investments.length > 0 && (
        <section
          aria-labelledby="accounts-investments"
          className="min-w-0 space-y-1.5"
        >
          <SectionTitle
            id="accounts-investments"
            title="Investissements"
            end={<InvestmentsTools totals={summary.data?.totals} />}
          />
          <Card className="min-w-0">
            <CardHeader className="gap-3">
              <InvestmentsHeader
                totalCents={summary.data?.totals.valueCents ?? sum(investments)}
                totals={summary.data?.totals}
              />
            </CardHeader>
            <CardContent className="px-2">
              <AccountList
                from="accounts"
                groups={[
                  {
                    id: 'investments',
                    accounts: investmentList,
                  },
                ]}
              />
            </CardContent>
          </Card>
        </section>
      )}
      {archivedShown.length > 0 && (
        <section
          aria-labelledby="accounts-archived"
          className="min-w-0 space-y-1.5"
        >
          {/* Out of the lists and imports, history kept: open one to
              bring it back. */}
          <SectionTitle id="accounts-archived" title="Archivés" />
          <Card className="min-w-0 py-2">
            <CardContent className="px-2">
              <AccountList
                from="accounts"
                groups={[
                  {
                    id: 'archived',
                    accounts: archivedShown.map((account) => listItem(account)),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  )
}

/** A section's total, level with its title. */
function SectionTotal({ cents }: { cents: number }) {
  return (
    <span className="font-semibold whitespace-nowrap tabular-nums">
      <span className="sr-only">Total </span>
      {formatCents(cents)}
    </span>
  )
}
