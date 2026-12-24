import { Button, Skeleton, EmptyState } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  FileUpIcon,
  LandmarkIcon,
  PencilLineIcon,
  TrendingUpIcon,
} from 'lucide-react'
import { useState } from 'react'
import {
  investmentRows,
  isInvestmentType,
  listItem,
} from '@capi/shared/accounts'
import type { AccountDto } from '#/api/types.gen'
import { PageHeader, menuPageLead } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { useAccountTypeShown, useModuleOn, useModuleQuery } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { AccountEditor } from './AccountEditor'
import { AddInvestmentSheet } from './AddInvestmentSheet'
import { InvestmentsHeader, InvestmentsTools } from './InvestmentsHeader'
import { formatCents } from '@capi/shared/money'
import { balanceOnlyAccounts } from '@capi/shared/account-values'
import { BalancesSheet } from './BalancesSheet'
import { AccountList } from './AccountList'
import {
  archivedAccountsQuery,
  investmentsSummaryQuery,
} from '#/components/account-core'
import { LoadError } from '#/components/errors'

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
  // Crypto is one row of the list, opening its page (#713).
  const investmentList = investmentRows(
    investments.map((account) => listItem(account, byId.get(account.id))),
  )
  const archivedShown = shownAccounts(archived.data, shown)
  const typedBalances = balanceOnlyAccounts(list)
  const sum = (items: AccountDto[]) =>
    items.reduce((total, account) => total + (account.balanceCents ?? 0), 0)

  return (
    <div className="@container space-y-6">
      <PageHeader
        // Patrimoine's first tab (#713): the tabs above it say which one.
        title="Patrimoine"
        {...menuPageLead(<LandmarkIcon />)}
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
        <LoadError error={accounts.error} onRetry={() => accounts.refetch()} />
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
      {/* Each account a card of its own, the sections' titles and the
          investments' figure and ring on the page (the owner,
          2026-12-18); one column on every width (#540). */}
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
          <AccountList
            from="accounts"
            cards
            groups={[{ id: 'cash', accounts: cash.map((a) => listItem(a)) }]}
          />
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
          <div className="space-y-3 px-1 pb-2">
            <InvestmentsHeader
              totalCents={summary.data?.totals.valueCents ?? sum(investments)}
              totals={summary.data?.totals}
            />
          </div>
          <AccountList
            from="accounts"
            cards
            groups={[{ id: 'investments', accounts: investmentList }]}
          />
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
          <AccountList
            from="accounts"
            cards
            groups={[
              {
                id: 'archived',
                accounts: archivedShown.map((account) => listItem(account)),
              },
            ]}
          />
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
