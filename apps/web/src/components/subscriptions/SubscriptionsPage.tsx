import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  EmptyState,
  Skeleton,
  Spinner,
  cn,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarClockIcon,
  CalendarSyncIcon,
  FileUpIcon,
  PlusIcon,
  RepeatIcon,
  ScanSearchIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { plural } from '#/lib/plural'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { groupItems, todayInParis } from './format'
import {
  afterRecurringChanged,
  detectRecurring,
  recurringErrorMessage,
  recurringListQuery,
} from './queries'
import { AddPrepaidSheet } from './AddPrepaidSheet'
import { AddSubscriptionSheet } from './AddSubscriptionSheet'
import { CollapsedSection, EndedSection } from './EndedSection'
import { RecurringAvatar } from './RecurringAvatar'
import { EndRecurringSheet } from './EndRecurringSheet'
import { RecurringEditor } from './RecurringEditor'
import { byMonthlyShare, monthlyShare, RecurringList } from './RecurringList'
import { NextChargeCard } from './NextChargeCard'
import { walletColors } from './wallet'
import { RenewalReminders } from './RenewalReminders'
import { SECTION_COLORS } from './SectionTiles'
import { countedItems, RecurringSummary } from './RecurringSummary'
import { UnfollowedSection } from './UnfollowedSection'
import { SuggestionsSection } from './SuggestionsSection'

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

/**
 * Subscriptions and fixed costs: recurring series detected from the
 * transactions (transfers and one-offs never count), reviewed by the user,
 * with their monthly and yearly costs, price changes and the next debits.
 */
export function SubscriptionsPage() {
  const today = todayInParis()
  const queryClient = useQueryClient()
  const list = useQuery(recurringListQuery)
  const categories = useQuery(categoriesQuery)
  const [editing, setEditing] = useState<RecurringItemDto | null>(null)
  const [ending, setEnding] = useState<RecurringItemDto | null>(null)
  const [addingPrepaid, setAddingPrepaid] = useState(false)
  const [adding, setAdding] = useState(false)
  const [changingPlan, setChangingPlan] = useState<RecurringItemDto | null>(
    null,
  )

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

  const groups = list.data ? groupItems(list.data) : null
  const confirmedCount = groups
    ? groups.subscriptions.length +
      groups.fixed.length +
      groups.variable.length +
      groups.incomes.length
    : 0
  const empty =
    groups !== null &&
    confirmedCount === 0 &&
    groups.suggestions.length === 0 &&
    groups.ended.length === 0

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
        leading={<PageTile icon={<CalendarSyncIcon />} />}
        actions={[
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
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger les abonnements.</AlertTitle>
          <AlertDescription>
            <Button size="sm" outline onClick={() => void list.refetch()}>
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {empty && (
        <EmptyState
          icon={searching ? <Spinner /> : <RepeatIcon />}
          tone="var(--chart-7)"
          title={searching ? 'Recherche en cours…' : 'Pas encore d’abonnement'}
          actions={
            searching ? undefined : (
              <>
                <Button asChild size="lg">
                  <Link to={ROUTES.import}>
                    <FileUpIcon aria-hidden />
                    Importer un relevé
                  </Link>
                </Button>
                <Button
                  ghost
                  size="sm"
                  iconStart={<ScanSearchIcon />}
                  onClick={() => detect.mutate({ automatic: false })}
                >
                  Relancer la recherche
                </Button>
              </>
            )
          }
        />
      )}

      {groups && !empty && (
        <>
          <RecurringSummary groups={groups} />

          <NextChargeCard
            items={list.data ?? []}
            today={today}
            colors={walletColors(byMonthlyShare(groups.subscriptions))}
            onOpen={setEditing}
          />

          <RenewalReminders
            items={list.data ?? []}
            today={today}
            onEnd={setEnding}
          />

          {groups.suggestions.length > 0 && (
            <SuggestionsSection
              suggestions={groups.suggestions}
              onEdit={setEditing}
            />
          )}

          <UnfollowedSection today={today} />

          {confirmedCount > 0 && (
            <section aria-label="Opérations récurrentes" className="space-y-5">
              <RecurringList
                title="Abonnements"
                color={SECTION_COLORS.subscription}
                items={groups.subscriptions}
                today={today}
                onEdit={setEditing}
                maxMonthlyCents={maxMonthlyCents}
                look="wallet"
              />
              <RecurringList
                title="Autres charges fixes"
                color={SECTION_COLORS.fixed}
                items={groups.fixed}
                today={today}
                onEdit={setEditing}
                maxMonthlyCents={maxMonthlyCents}
                look="tickets"
              />
              <RecurringList
                title="Charges variables"
                color={SECTION_COLORS.variable}
                items={groups.variable}
                today={today}
                onEdit={setEditing}
                maxMonthlyCents={maxMonthlyCents}
              />
              <RecurringList
                title="Revenus récurrents"
                items={groups.incomes}
                today={today}
                onEdit={setEditing}
              />
            </section>
          )}

          <EndedSection
            items={groups.ended}
            today={today}
            onEdit={setEditing}
          />

          {groups.dismissed.length > 0 && (
            <CollapsedSection
              title="Ignorés"
              count={groups.dismissed.length}
              countLabel="éléments ignorés"
            >
              <ul className={ROW_LIST}>
                {groups.dismissed.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-label={`Modifier ${item.name}`}
                      className={cn(
                        ROW_BUTTON,
                        'flex min-w-0 items-center gap-3 px-3 py-2',
                      )}
                      onClick={() => setEditing(item)}
                    >
                      <span className="opacity-60 grayscale">
                        <RecurringAvatar item={item} today={today} />
                      </span>
                      <span className="text-muted-foreground min-w-0 flex-1 truncate">
                        {item.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </CollapsedSection>
          )}
        </>
      )}

      <RecurringEditor
        item={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        categories={categories.data ?? []}
        today={today}
        onEnd={(item) => {
          setEditing(null)
          setEnding(item)
        }}
        onChangePlan={(item) => {
          setEditing(null)
          setChangingPlan(item)
        }}
      />
      <AddSubscriptionSheet
        open={adding || changingPlan !== null}
        onOpenChange={(open) => {
          if (open) return
          setAdding(false)
          setChangingPlan(null)
        }}
        today={today}
        categories={categories.data ?? []}
        item={changingPlan}
      />
      <AddPrepaidSheet
        open={addingPrepaid}
        onOpenChange={setAddingPrepaid}
        today={today}
      />
      <EndRecurringSheet
        item={ending}
        onOpenChange={(open) => {
          if (!open) setEnding(null)
        }}
        today={today}
      />
    </div>
  )
}
