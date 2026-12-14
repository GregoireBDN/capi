import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Skeleton,
  EmptyState,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  FileUpIcon,
  LayoutDashboardIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { NewAccountButton } from '#/components/accounts/AccountEditor'
import { GiftCardsChip } from '#/components/accounts'
import { PageHeader, useRegisterPageAction } from '#/components/app-shell'
import { currentDay } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'
import {
  BalancesElement,
  EnvelopesElement,
  InvestmentsElement,
  NetWorthElement,
  OwedElement,
  UpcomingElement,
} from './layout/elements'
import { AddExpenseAction } from './layout/AddExpenseAction'
import { MonthFlowsElement } from './layout/MonthFlowsElement'
import { DashboardEditor } from './layout/DashboardEditor'
import { useModules } from '#/lib/modules'
import { isElementShown, RETIRED } from './layout/catalogue'
import { dashboardLayoutQuery } from './layout/queries'
import { DayCalendar } from './DayCalendar'
import { MonthEnvelopes } from './MonthEnvelopes'
import { dashboardOverviewQuery } from './queries'

const longDay = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

const weekday = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  timeZone: 'UTC',
})

/** `2026-11-21` → « Samedi ». */
function formatWeekday(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  const text = weekday.format(new Date(Date.UTC(year, month - 1, date)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** `2026-11-21` → « Samedi 21 novembre ». */
export function formatToday(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  const text = longDay.format(new Date(Date.UTC(year, month - 1, date)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  )
}

/**
 * The dashboard, read in a few seconds each time the app opens (#405, the
 * owner's direction « A. À faire, puis un chiffre »). It follows today, not
 * a month (past months are read in « Bilan du mois »). Calm since #949 (the
 * owner, 2026-12-11): no task and no warning here, what is waiting is
 * counted outside it (`useTodos`, the « À faire » screen); first the tracked
 * budgets, where an expense is noted in one tap (« Reste à dépenser » and
 * « Fin de mois » left it, the owner's « A · Budgets seuls », 2026-12-11). Everything else is one tap away on its page: the
 * accounts on Comptes, the month's figures on Bilan du mois, the year's
 * income and expenses on Épargne.
 */
export function DashboardPage({ banner }: { banner?: ReactNode }) {
  const today = currentDay()
  const overview = useQuery(dashboardOverviewQuery())
  const layout = useQuery(dashboardLayoutQuery)
  const [editor, setEditor] = useState<{
    open: boolean
    type?: DashboardWidgetDto['type']
  }>({ open: false })
  // « ⋮ → Personnaliser » (#495), once the layout is known.
  useRegisterPageAction(
    layout.data
      ? {
          label: 'Personnaliser',
          icon: <SlidersHorizontalIcon />,
          onSelect: () => setEditor({ open: true }),
        }
      : null,
  )

  const data = overview.data
  const isEmpty = data !== undefined && data.accounts.length === 0

  return (
    <div className="@container space-y-3">
      {/* No « Importer » nor « À faire » here (#949): what is waiting is
          signalled outside the dashboard. */}
      {/* Today as a calendar page, the weekday under the title (the
          owner's « D1 · Calendrier »); the full date for screen readers. */}
      <PageHeader
        title="Tableau de bord"
        leading={<DayCalendar day={today} />}
        description={
          <>
            <span className="text-primary text-sm font-semibold">
              {formatWeekday(today)}
            </span>
            <span className="sr-only"> {formatToday(today)}</span>
          </>
        }
      />

      {banner}

      {(overview.isPending || layout.isPending) && <DashboardSkeleton />}

      {/* A failed background refetch keeps showing the last figures. */}
      {overview.isError && !data && (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger le tableau de bord.</AlertTitle>
          <AlertDescription>
            <Button
              outline
              variant="secondary"
              size="sm"
              onClick={() => void overview.refetch()}
            >
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isEmpty && (
        <EmptyState
          icon={<LayoutDashboardIcon />}
          title="Pas encore de compte"
          actions={
            <>
              <Button asChild size="lg">
                <Link to={ROUTES.import}>
                  <FileUpIcon aria-hidden />
                  Importer un relevé
                </Link>
              </Button>
              <NewAccountButton
                ghost
                size="sm"
                label="Ajouter un compte"
                from="dashboard"
              />
            </>
          }
        />
      )}

      {/* Gift cards being spent (#941), above the elements. */}
      <GiftCardsChip today={today} />

      {data && !isEmpty && !layout.isPending && (
        <DashboardElements
          // A layout that fails to load leaves today's dashboard.
          widgets={layout.data?.widgets ?? DEFAULT_WIDGETS}
          overview={data}
          today={today}
          onEdit={
            layout.data
              ? (widget) => setEditor({ open: true, type: widget.type })
              : undefined
          }
        />
      )}
      {layout.data && (
        <DashboardEditor
          open={editor.open}
          onOpenChange={(open) => setEditor((state) => ({ ...state, open }))}
          layout={layout.data}
          initialType={editor.type}
        />
      )}
    </div>
  )
}

/** Today's dashboard, while the saved layout cannot be read. */
const DEFAULT_WIDGETS: DashboardWidgetDto[] = (
  ['tracked_budgets', 'net_worth'] as const
).map((type) => ({
  type,
  hidden: false,
  accountIds: null,
  envelopeIds: null,
  settings: {},
}))

/**
 * The owner's elements in their order (#495), one column on every screen.
 * A retired type from an old layout (`RETIRED`) is not drawn.
 */
function DashboardElements({
  widgets,
  overview,
  today,
  onEdit,
}: {
  widgets: DashboardWidgetDto[]
  overview: DashboardOverviewDto
  today: string
  onEdit?: (widget: DashboardWidgetDto) => void
}) {
  // The elements of switched-off modules stay saved, unseen (#982).
  const isOn = useModules()
  const shown = widgets.filter(
    (widget) =>
      !widget.hidden &&
      !RETIRED.has(widget.type) &&
      isElementShown(widget.type, isOn),
  )
  const year = today.slice(0, 4)
  const tracked = shown.some((widget) => widget.type === 'tracked_budgets')

  function render(widget: DashboardWidgetDto): ReactNode {
    const edit = onEdit ? () => onEdit(widget) : undefined
    switch (widget.type) {
      case 'tracked_budgets':
        return (
          <MonthEnvelopes
            categoryIds={widget.categoryIds ?? null}
            onEdit={edit}
          />
        )
      case 'net_worth':
        return (
          <NetWorthElement overview={overview} widget={widget} onEdit={edit} />
        )
      case 'balances':
        return (
          <BalancesElement
            overview={overview}
            widget={widget}
            year={year}
            onEdit={edit}
          />
        )
      case 'owed':
        return <OwedElement widget={widget} />
      case 'upcoming_debits':
        return <UpcomingElement widget={widget} today={today} onEdit={edit} />
      case 'month_flows':
        return <MonthFlowsElement overview={overview} />
      case 'envelopes':
        return <EnvelopesElement widget={widget} />
      case 'investments':
        return <InvestmentsElement widget={widget} onEdit={edit} />
      default:
        return null
    }
  }

  return (
    <>
      {/* One column on every screen: each element takes the whole row. */}
      <div className="grid grid-cols-1 gap-3">
        {shown.map((widget) => (
          <div
            key={widget.type}
            data-element={widget.type}
            className="min-w-0 empty:hidden"
          >
            {render(widget)}
          </div>
        ))}
      </div>
      {/* « Ajouter une dépense » stays in « ⋮ » without « Budgets suivis ». */}
      {!tracked && <AddExpenseAction />}
    </>
  )
}
