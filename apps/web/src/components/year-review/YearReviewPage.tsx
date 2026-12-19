import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  EmptyState,
  Skeleton,
  ItemRow,
  Meter,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarRangeIcon, NotebookPenIcon } from 'lucide-react'
import type { YearReviewDto } from '#/api/types.gen'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { SpendingCategoryIcon, OTHER_COLOR } from '#/components/spending'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { ROUTES } from '#/lib/routes'
import { MonthTitleLabel, YearTitleKeys } from '#/components/month'
import { GapBars, SectionTitle } from '#/components/shared'
import { yearReviewQuery } from './queries'
import { Increase, Tiles } from './YearCards'
import { MonthGrid } from './MonthGrid'

export interface YearReviewPageProps {
  /** The year asked for; the API's default year when absent. */
  year?: number
  onYearChange: (year: number) => void
}

/**
 * « Bilan de l'année » (#666, the owner's « A. Le chiffre, puis les mois »):
 * what was kept over the year in large, the twelve months as income /
 * expense bars, the categories that cost the most and the one that grew the
 * most, then the net worth, the subscriptions and the envelopes. Transfers
 * between own accounts never count; a partial year is compared like for
 * like with the same days of the year before.
 */
export function YearReviewPage({ year, onYearChange }: YearReviewPageProps) {
  const query = useQuery(yearReviewQuery(year))
  const data = query.data
  const today = new Date()
  const currentYear = today.getFullYear()
  const shown = year ?? data?.period.year ?? currentYear
  const navigate = useNavigate()

  return (
    <div className="@container space-y-6">
      {/* The same head as « Bilan » (owner, 2026-12-18): the menu's icon
          on a blue tile with its « ‹ » back to the menu, the year under the
          title opening the month's picker (a month leaves the year, owner's
          « A · Dans le choix du mois »), ‹ › at the end. */}
      <PageHeader
        title="Bilan"
        {...menuPageLead(<NotebookPenIcon />)}
        description={
          <MonthTitleLabel
            month={`${shown}-01`}
            label={`Année ${shown}`}
            onMonthChange={(month) =>
              void navigate({ to: ROUTES.monthReview, search: { month } })
            }
            wholeYear={{ selected: true, onSelect: onYearChange }}
          />
        }
        trailing={
          <YearTitleKeys
            year={shown}
            min={Math.min(data?.years[0] ?? shown, shown)}
            max={Math.max(currentYear, shown)}
            onYearChange={onYearChange}
          />
        }
      />
      {query.isError && !data ? (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger le bilan de l’année.</AlertTitle>
          <AlertDescription>
            <Button
              outline
              variant="secondary"
              size="sm"
              onClick={() => void query.refetch()}
            >
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      ) : !data ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-56 rounded-[var(--radius-card)]" />
          <Skeleton className="h-72 rounded-[var(--radius-card)]" />
        </div>
      ) : data.period.status === 'empty' ? (
        <EmptyState
          icon={<CalendarRangeIcon />}
          title={`Pas d’opérations en ${data.period.year}`}
          actions={
            <Button asChild>
              <Link to={ROUTES.import}>Importer un relevé</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <SavedAnswer data={data} />
          <MonthBars data={data} />
          <Categories data={data} />
          {data.biggestIncrease && (
            <Increase data={data} category={data.biggestIncrease} />
          )}
          <Tiles data={data} />
        </div>
      )}
    </div>
  )
}

/** "Données jusqu’au 28 nov." while partial, "Année complète" once done. */
function describe(data: YearReviewDto): string {
  const { period } = data
  if (period.status === 'partial' && period.until) {
    return `Données jusqu’au ${formatShortDay(period.until)}`
  }
  if (period.status === 'complete') return 'Année complète'
  return 'L’année d’un coup d’œil'
}

/**
 * The year's answer like the month's (owner, 2026-12-18): money in and out
 * as two bars, the saved block at the end (`GapBars`), how far the data
 * goes and the year before in one muted line under them. No big figure.
 */
function SavedAnswer({ data }: { data: YearReviewDto }) {
  const { totals, previous, period } = data
  const diff = previous ? totals.savedCents - previous.savedCents : null
  return (
    <section
      aria-label="L’année en bref"
      data-slot="year-saved"
      className="space-y-2"
    >
      <GapBars
        incomeCents={Math.max(totals.incomeCents, 0)}
        expenseCents={Math.max(-totals.expenseCents, 0)}
      />
      <p
        className="text-muted-foreground px-1 text-sm"
        data-slot="year-compared"
      >
        {describe(data)}
        {diff !== null &&
          ` · ${
            diff === 0
              ? `autant qu’en ${period.previousYear}`
              : `${diff > 0 ? '+' : '−'}${formatWholeEuros(Math.abs(diff))} vs ${period.previousYear}`
          }`}
      </p>
    </section>
  )
}

function MonthBars({ data }: { data: YearReviewDto }) {
  return (
    <section className="min-w-0 space-y-1.5">
      <SectionTitle title="Mois par mois" />
      <MonthGrid months={data.months} />
    </section>
  )
}

/** One card per category (owner, 2026-12-18), its bar under its name. */
function Categories({ data }: { data: YearReviewDto }) {
  if (data.categories.length === 0) return null
  const max = data.categories[0].spentCents
  return (
    <section className="min-w-0 space-y-1.5">
      <SectionTitle title="Ce qui a coûté le plus" />
      <ul className="space-y-2">
        {data.categories.map((category) => (
          <li key={category.categoryId ?? 'none'}>
            <ItemRow
              variant="card"
              leading={<SpendingCategoryIcon item={category} />}
              title={category.name ?? 'Sans catégorie'}
              amount={formatWholeEuros(category.spentCents)}
              meter={
                <Meter
                  value={category.spentCents}
                  max={max}
                  color={category.color ?? OTHER_COLOR}
                />
              }
            />
          </li>
        ))}
        {data.otherCents > 0 && (
          <li>
            <ItemRow
              variant="card"
              leading={<SpendingCategoryIcon item="other" />}
              title={<span className="text-muted-foreground">Autres</span>}
              amount={formatWholeEuros(data.otherCents)}
            />
          </li>
        )}
      </ul>
    </section>
  )
}
