import { Skeleton } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarClockIcon,
  CalendarSyncIcon,
  PlusIcon,
  ScanSearchIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { AccountDto } from '#/api/types.gen'
import { accountPageLead, PageHeader, PageTile } from '#/components/app-shell'
import { plural } from '#/lib/plural'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { LoadError } from '#/components/errors'
import { AccountLine, ofAccount, useAllAccountsAction } from './AccountFilter'
import { groupItems, todayInParis } from './format'
import {
  afterRecurringChanged,
  detectRecurring,
  recurringErrorMessage,
  recurringListQuery,
} from './queries'
import { NoSubscription } from './NoSubscription'
import { AddPrepaidSheet } from './AddPrepaidSheet'
import { AddSubscriptionSheet } from './AddSubscriptionSheet'
import { monthlyShare } from './RecurringList'
import { RecurringZones } from './RecurringZones'
import { countedItems, RecurringSummary } from './RecurringSummary'
import { useItemPanels } from './useItemPanels'
import { YearAheadCard } from './YearAheadCard'

function PageSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-36 w-full rounded-xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  )
}

/** The page's tile, going back to the account it is filtered on (#1277). */
function pageLead(account: AccountDto | undefined) {
  return account
    ? {
        ...accountPageLead(<CalendarSyncIcon />, account),
        description: <AccountLine account={account} />,
      }
    : { leading: <PageTile icon={<CalendarSyncIcon />} /> }
}

/**
 * Subscriptions and fixed costs: recurring series detected from the
 * transactions (transfers and one-offs never count), reviewed by the user,
 * with their monthly and yearly costs, price changes and the next debits.
 * `accountId` (from an account's page) keeps that account's only (#1277).
 */
export function SubscriptionsPage({ accountId }: { accountId?: string } = {}) {
  const today = todayInParis()
  const queryClient = useQueryClient()
  const list = useQuery(recurringListQuery)
  const categories = useQuery(categoriesQuery)
  const accounts = useQuery({ ...accountsQuery, enabled: !!accountId })
  const account = accounts.data?.find((a) => a.id === accountId)
  const allAccounts = useAllAccountsAction(accountId)
  const { onEdit, onEnd, panels } = useItemPanels(today)
  const [addingPrepaid, setAddingPrepaid] = useState(false)
  const [adding, setAdding] = useState(false)

  const detect = useMutation({
    // `automatic`: run on its own when the page has nothing to show.
    mutationFn: (_: { automatic: boolean }) => detectRecurring(),
    onSuccess: async (result, { automatic }) => {
      if (!automatic || result.createdCount > 0) {
        toast.success(
          result.createdCount > 0
            ? `${plural(result.createdCount, 'nouvelle suggestion', 'nouvelles suggestions')}`
            : 'Analyse terminée : aucune nouvelle suggestion',
        )
      }
      await afterRecurringChanged(queryClient)
    },
    onError: (error, { automatic }) => {
      if (!automatic) toast.error(recurringErrorMessage(error))
    },
  })

  const items = ofAccount(list.data ?? [], accountId)
  const groups = list.data ? groupItems(items) : null
  const confirmedCount = groups
    ? groups.subscriptions.length +
      groups.fixed.length +
      groups.variable.length +
      groups.incomes.length
    : 0
  const nothing =
    groups !== null &&
    confirmedCount === 0 &&
    groups.suggestions.length === 0 &&
    groups.ended.length === 0
  const empty = nothing && !accountId

  // Nothing found yet (history imported before the detection ran on
  // imports, or never analysed): look once, without waiting for the button.
  const autoDetected = useRef(false)
  const mutateDetect = detect.mutate
  useEffect(() => {
    if (!empty || autoDetected.current) return
    autoDetected.current = true
    mutateDetect({ automatic: true })
  }, [empty, mutateDetect])
  const searching = empty && detect.isPending

  // The debit sections' bars measure against the biggest monthly cost;
  // recurring incomes against their own.
  const maxMonthlyCents = groups
    ? Math.max(
        0,
        ...countedItems([
          ...groups.subscriptions,
          ...groups.fixed,
          ...groups.variable,
        ]).map(monthlyShare),
      )
    : 0

  // Detection runs after every import (#545): a second look is rare, so it
  // waits in the menu (the empty page offers it as a button).
  const relaunch = {
    label: 'Relancer la recherche',
    icon: <ScanSearchIcon />,
    loading: detect.isPending,
    onSelect: () => detect.mutate({ automatic: false }),
  }

  return (
    <div className="@container mx-auto max-w-2xl space-y-6">
      <PageHeader
        // A page of its own, a Menu tile (#942); in E (#1096) its icon on a
        // primary tile, like Budget, and no subtitle.
        title="Abonnements"
        {...pageLead(account)}
        actions={[
          ...allAccounts,
          {
            label: 'Ajouter un abonnement',
            icon: <PlusIcon />,
            onSelect: () => setAdding(true),
          },
          ...(empty ? [] : [relaunch]),
          {
            label: 'Ajouter un abonnement prépayé',
            icon: <CalendarClockIcon />,
            onSelect: () => setAddingPrepaid(true),
          },
        ]}
      />

      {list.isPending && <PageSkeleton />}

      {list.isError && (
        <LoadError error={list.error} onRetry={() => list.refetch()} />
      )}

      {nothing && (
        <NoSubscription
          filtered={!!accountId}
          searching={searching}
          onSearch={relaunch.onSelect}
        />
      )}

      {groups && !nothing && (
        <>
          <RecurringSummary groups={groups} />
          {/* Its page counts every account: not under a filter. */}
          {!accountId && <YearAheadCard items={items} today={today} />}

          <RecurringZones
            groups={groups}
            items={items}
            accountId={accountId}
            today={today}
            maxMonthlyCents={maxMonthlyCents}
            onEdit={onEdit}
            onEnd={onEnd}
          />
        </>
      )}

      {panels}
      <AddSubscriptionSheet
        open={adding}
        onOpenChange={setAdding}
        today={today}
        categories={categories.data ?? []}
        item={null}
      />
      <AddPrepaidSheet
        open={addingPrepaid}
        onOpenChange={setAddingPrepaid}
        today={today}
      />
    </div>
  )
}
