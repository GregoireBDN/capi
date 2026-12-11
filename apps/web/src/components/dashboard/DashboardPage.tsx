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
import type {
  DashboardOverviewDto,
  DashboardWidgetDto,
  MonthReviewDto,
} from '#/api/types.gen'
import { NewAccountButton } from '#/components/accounts/AccountEditor'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { useRegisterPageAction } from '#/components/app-shell/page-actions'
import { coverageQuery } from '#/components/month/coverage'
import { currentDay, currentMonth } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'
import { GlanceCard } from './GlanceCard'
import {
  BalancesElement,
  EnvelopesElement,
  ForecastElement,
  InvestmentsElement,
  MonthFlowsElement,
  NetWorthElement,
  OwedElement,
  UpcomingElement,
} from './layout/elements'
import { AddExpenseAction } from './layout/AddExpenseAction'
import { DashboardEditor } from './layout/DashboardEditor'
import { useModules } from '#/lib/modules'
import { isElementShown } from './layout/catalogue'
import { groupWidgets } from './layout/group'
import type { Block } from './layout/group'
import { dashboardLayoutQuery } from './layout/queries'
import { MonthEnvelopes } from './MonthEnvelopes'
import { dashboardOverviewQuery, dashboardReviewQuery } from './queries'

const longDay = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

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
 * counted outside it (`useTodos`, the « À faire » screen); first one card with what
 * is left to spend this month against the pace, the end of the month and
 * today's net worth (`GlanceCard`), then the envelopes, where an expense is
 * noted in one tap. Everything else is one tap away on its page: the
 * accounts on Comptes, the month's figures on Bilan du mois, the year's
 * income and expenses on Épargne.
 */
export function DashboardPage({ banner }: { banner?: ReactNode }) {
  const today = currentDay()
  const month = currentMonth()
  const overview = useQuery(dashboardOverviewQuery())
  const review = useQuery(dashboardReviewQuery(month))
  const coverage = useQuery(coverageQuery)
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
  const dataUntil = coverage.data?.dataUntil ?? null

  return (
    <div className="@container space-y-3">
      {/* No « Importer » nor « À faire » here (#949): what is waiting is
          signalled outside the dashboard. */}
      <PageHeader title="Tableau de bord" description={formatToday(today)} />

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

      {data && !isEmpty && !layout.isPending && (
        <DashboardElements
          // A layout that fails to load leaves today's dashboard.
          widgets={layout.data?.widgets ?? DEFAULT_WIDGETS}
          overview={data}
          review={review.data}
          reviewFailed={review.isError}
          onRetryReview={() => void review.refetch()}
          today={today}
          dataUntil={dataUntil}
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
  [
    ['left_to_spend', 'large'],
    ['forecast', 'small'],
    ['net_worth', 'small'],
    ['tracked_budgets', 'large'],
  ] as const
).map(([type, size]) => ({
  type,
  size,
  hidden: false,
  accountIds: null,
  envelopeIds: null,
  settings: {},
}))

/**
 * The owner's elements in their order (#495): one column on a phone; on a
 * wide page two, a « large » element taking the whole row.
 */
function DashboardElements({
  widgets,
  overview,
  review,
  reviewFailed,
  onRetryReview,
  today,
  dataUntil,
  onEdit,
}: {
  widgets: DashboardWidgetDto[]
  overview: DashboardOverviewDto
  review: MonthReviewDto | undefined
  reviewFailed: boolean
  onRetryReview: () => void
  today: string
  dataUntil: string | null
  onEdit?: (widget: DashboardWidgetDto) => void
}) {
  // The elements of switched-off modules stay saved, unseen (#982).
  const isOn = useModules()
  const blocks = groupWidgets(
    widgets.filter((widget) => isElementShown(widget.type, isOn)),
  )
  const year = today.slice(0, 4)
  const tracked = blocks.some(
    (block) => block.widget.type === 'tracked_budgets',
  )

  function render(block: Block): ReactNode {
    const { widget } = block
    const edit = onEdit ? () => onEdit(widget) : undefined
    if (block.kind === 'glance') {
      if (review) {
        return (
          <GlanceCard
            review={review}
            today={today}
            dataUntil={dataUntil}
            rows={block.rows}
          />
        )
      }
      if (reviewFailed) {
        return (
          <Alert>
            <AlertTitle>Le mois en cours est indisponible.</AlertTitle>
            <AlertDescription>
              <Button
                outline
                variant="secondary"
                size="sm"
                onClick={onRetryReview}
              >
                Réessayer
              </Button>
            </AlertDescription>
          </Alert>
        )
      }
      return (
        <Skeleton
          className="h-64 rounded-xl"
          aria-busy="true"
          aria-label="Chargement du mois"
        />
      )
    }
    switch (widget.type) {
      case 'todo':
        // Calm (#949): what is waiting is signalled outside the dashboard.
        return null
      case 'tracked_budgets':
        return (
          <MonthEnvelopes
            categoryIds={widget.categoryIds ?? null}
            onEdit={edit}
          />
        )
      case 'forecast':
        return <ForecastElement widget={widget} onEdit={edit} />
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
      case 'left_to_spend':
        return null
    }
  }

  return (
    <>
      {/* One column on every screen: each element takes the whole row. */}
      <div className="grid grid-cols-1 gap-3">
        {blocks.map((block) => (
          <div
            key={block.widget.type}
            data-element={block.widget.type}
            className="min-w-0 empty:hidden"
          >
            {render(block)}
          </div>
        ))}
      </div>
      {/* « Ajouter une dépense » stays in « ⋮ » without « Budgets suivis ». */}
      {!tracked && <AddExpenseAction />}
    </>
  )
}
