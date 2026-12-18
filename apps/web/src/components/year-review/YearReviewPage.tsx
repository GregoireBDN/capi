import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  cn,
  EmptyState,
  Skeleton,
  ItemRow,
  Meter,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarRangeIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
} from 'lucide-react'
import type { YearMonthDto, YearReviewDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { SpendingCategoryIcon, OTHER_COLOR } from '#/components/spending'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { currentMonth, formatMonth, shiftMonth } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'
import { YearTitleKeys } from '#/components/month'
import { GapBars, ReviewModeTile, SectionTitle } from '#/components/shared'
import { yearReviewQuery } from './queries'
import { Increase, Tiles } from './YearCards'

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

function monthDate(month: string): Date {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1, 1))
}

/** `2026-11` → "novembre". */
function nameOf(month: string): string {
  return monthName.format(monthDate(month))
}

/** Hatching of a month (or year) only partly known. */
const PARTIAL =
  'bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.55)_0_3px,transparent_3px_6px)]'

/** The month the « ‹ » goes back to: last month this year, December before. */
function monthOf(year: number): { month?: string } {
  const fallback = shiftMonth(currentMonth(), -1)
  const fallbackYear = Number(fallback.slice(0, 4))
  if (year === fallbackYear) return {}
  return { month: year < fallbackYear ? `${year}-12` : currentMonth() }
}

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

  return (
    <div className="@container space-y-6">
      {/* The same head as « Bilan » (owner, 2026-12-18): the menu's icon
          on a blue tile, the year under the title, ‹ › at the end. */}
      <PageHeader
        title="Bilan"
        leading={
          <ReviewModeTile
            mode="year"
            link={{ to: ROUTES.monthReview, search: monthOf(shown) }}
          />
        }
        description={
          <span className="text-primary text-sm font-semibold md:text-base">
            Année {shown}
          </span>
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
          {/* The way back to the month, the mirror of Bilan's « L’année »
              card (owner, 2026-12-18: the pill above the head was « trop
              collé au header »). */}
          <MonthCard year={shown} />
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

/** « Novembre 2026 › »: back to the month the year was opened from. */
function MonthCard({ year }: { year: number }) {
  const search = monthOf(year)
  const month = search.month ?? shiftMonth(currentMonth(), -1)
  return (
    <Link
      to={ROUTES.monthReview}
      search={search}
      aria-label={`Bilan de ${formatMonth(month)}`}
      className="glass-card rounded-card focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 p-4 outline-none focus-visible:ring-[3px]"
    >
      <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-[1.1rem]">
        <CalendarDaysIcon aria-hidden />
      </span>
      <span className="flex-1 font-semibold capitalize">
        {formatMonth(month)}
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-5 shrink-0"
      />
    </Link>
  )
}

/**
 * « Mois par mois » as one row a month (owner, 2026-12-18: the twelve
 * pairs of bars « pas très lisible »): its name and what it kept, a bar
 * under them (blue, red when more went out than came in), each
 * opening its « Bilan du mois ». Bars share one scale; an empty month is a
 * dash, the month still running hatched.
 */
function MonthBars({ data }: { data: YearReviewDto }) {
  const max = Math.max(1, ...data.months.map((m) => Math.abs(m.savedCents)))
  return (
    <section className="min-w-0 space-y-1.5">
      <SectionTitle title="Mois par mois" />
      <ol
        aria-label="Économisé par mois"
        className="glass-card rounded-card px-2 py-2"
      >
        {data.months.map((month) => (
          <MonthRow key={month.month} month={month} max={max} />
        ))}
      </ol>
    </section>
  )
}

function MonthRow({ month, max }: { month: YearMonthDto; max: number }) {
  const name = nameOf(month.month)
  const empty = month.status === 'empty'
  const partial = month.status === 'partial'
  const saved = month.savedCents
  const label = empty
    ? `${name} : pas encore de données`
    : `${name}${partial ? `, jusqu’au ${month.throughDay}` : ''} : ${saved >= 0 ? 'économisé' : 'dépensé en plus'} ${formatWholeEuros(Math.abs(saved))}`
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm capitalize">{name}</span>
        <span
          className={cn(
            'text-sm font-semibold tabular-nums',
            empty && 'text-muted-foreground font-normal',
            saved < 0 && 'text-destructive',
          )}
        >
          {empty
            ? '—'
            : `${saved >= 0 ? '+' : '−'}${formatWholeEuros(Math.abs(saved))}`}
        </span>
      </span>
      <span className="bg-muted/70 flex h-2 w-full overflow-hidden rounded-full">
        {!empty && (
          <span
            className={cn(
              'h-full rounded-full',
              saved >= 0 ? 'bg-chart-savings' : 'bg-destructive',
              partial && PARTIAL,
            )}
            style={{ width: `${Math.max(2, (Math.abs(saved) / max) * 100)}%` }}
          />
        )}
      </span>
    </>
  )
  const row =
    'flex min-h-11 flex-col justify-center gap-1.5 rounded-lg px-2 py-2 outline-none'
  return (
    <li>
      {empty ? (
        <span aria-label={label} role="img" className={row}>
          {body}
        </span>
      ) : (
        <Link
          to={ROUTES.monthReview}
          search={{ month: month.month }}
          aria-label={label}
          className={cn(
            row,
            'hover:bg-muted/60 focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          )}
        >
          {body}
        </Link>
      )}
    </li>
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
