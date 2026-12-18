import {
  Alert,
  AlertDescription,
  AlertTitle,
  AnswerFigure,
  Button,
  cn,
  EmptyState,
  Skeleton,
  ItemRow,
  Legend,
  Meter,
  SplitBar,
} from '@capi/ui'
import { monthsLegend } from './legend'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarRangeIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { YearMonthDto, YearReviewDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { SpendingCategoryIcon, OTHER_COLOR } from '#/components/spending'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { ROUTES } from '#/lib/routes'
import { YearNavigator } from '#/components/month'
import { SectionTitle } from '#/components/shared'
import { yearReviewQuery } from './queries'
import { Increase, sameDays, Tiles } from './YearCards'

const MONTH_INITIALS = [
  'J',
  'F',
  'M',
  'A',
  'M',
  'J',
  'J',
  'A',
  'S',
  'O',
  'N',
  'D',
]

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-11` → "novembre". */
function nameOf(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return monthName.format(new Date(Date.UTC(year, number - 1, 1)))
}

/** Hatching of a month (or year) only partly known. */
const PARTIAL =
  'bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.55)_0_3px,transparent_3px_6px)]'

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
      <YearNavigator
        year={shown}
        max={Math.max(currentYear, shown)}
        years={data?.years ?? []}
        onYearChange={onYearChange}
      />
      <PageHeader
        // One « Bilans » page, « Mois · Année » on its toolbar (#712).
        title="Bilans"
        description={data ? describe(data) : 'L’année d’un coup d’œil'}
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

function SavedAnswer({ data }: { data: YearReviewDto }) {
  const { totals, previous, period } = data
  const saved = totals.savedCents
  const spent = -totals.expenseCents
  const income = totals.incomeCents
  const keptShare = income > 0 ? Math.max(0, Math.min(1, saved / income)) : 0
  const partial = period.status === 'partial'
  const diff = previous ? saved - previous.savedCents : null

  return (
    <AnswerFigure
      data-slot="year-saved"
      label={
        saved >= 0
          ? `Économisé en ${period.year}${partial ? ' à ce jour' : ''}`
          : `Dépensé de plus que reçu en ${period.year}`
      }
      tone={saved >= 0 ? 'good' : 'bad'}
      value={formatSignedWholeEuros(saved)}
    >
      {totals.savingsRate !== null && saved > 0 && (
        <p className="bg-chart-delta-good/12 text-chart-delta-good inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold">
          {Math.round(totals.savingsRate * 100)} % des revenus
        </p>
      )}
      {income > 0 && (
        <div className="space-y-1.5">
          <SplitBar
            label={`Reçu ${formatWholeEuros(income)} : dépensé ${formatWholeEuros(spent)}, économisé ${formatWholeEuros(Math.max(0, saved))}`}
            className="h-2.5"
            gap={false}
            parts={[
              {
                key: 'spent',
                value: 1 - keptShare,
                color: 'var(--chart-expense)',
              },
              { key: 'kept', value: keptShare, color: 'var(--chart-income)' },
            ]}
          />
          <Legend
            className="gap-x-4"
            items={[
              {
                label: 'Dépensé',
                color: 'var(--chart-expense)',
                marker: 'square',
                amount: formatWholeEuros(spent),
              },
              {
                label: 'Reçu',
                color: 'var(--chart-income)',
                marker: 'square',
                amount: formatWholeEuros(income),
              },
            ]}
          />
        </div>
      )}
      {diff !== null && (
        <p className="text-muted-foreground text-sm" data-slot="year-compared">
          {diff === 0
            ? `Autant qu’en ${period.previousYear}`
            : `${formatWholeEuros(Math.abs(diff))} de ${diff > 0 ? 'plus' : 'moins'} qu’en ${period.previousYear}`}
          {sameDays(data)}
        </p>
      )}
    </AnswerFigure>
  )
}

/** E: the title on the page, the content in the card under it. */
function Section({
  title,
  after,
  children,
}: {
  title: string
  /** Under the card (a chart's legend). */
  after?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="min-w-0 space-y-1.5">
      <SectionTitle title={title} />
      <div className="glass-card rounded-card p-4">{children}</div>
      {after}
    </section>
  )
}

const BAR_HEIGHT = 128

function MonthBars({ data }: { data: YearReviewDto }) {
  const max = Math.max(
    1,
    ...data.months.flatMap((m) => [m.incomeCents, -m.expenseCents]),
  )
  const partial = data.months.some((m) => m.status === 'partial')
  return (
    <Section
      title="Mois par mois"
      // Under the card, never in it (owner, 2026-12-18).
      after={<Legend className="gap-x-4 px-1" items={monthsLegend(partial)} />}
    >
      <ol className="flex gap-0.5" aria-label="Revenus et dépenses par mois">
        {data.months.map((month, index) => (
          <MonthColumn
            key={month.month}
            month={month}
            initial={MONTH_INITIALS[index]}
            max={max}
          />
        ))}
      </ol>
    </Section>
  )
}

function MonthColumn({
  month,
  initial,
  max,
}: {
  month: YearMonthDto
  initial: string
  max: number
}) {
  const name = nameOf(month.month)
  const empty = month.status === 'empty'
  const partial = month.status === 'partial'
  const label = empty
    ? `${name} : pas encore de données`
    : `${name}${partial ? `, jusqu’au ${month.throughDay}` : ''} : reçu ${formatWholeEuros(month.incomeCents)}, dépensé ${formatWholeEuros(-month.expenseCents)}`
  const bar = (value: number, color: string) => (
    <span
      className={cn(
        'w-[min(0.6rem,40%)] rounded-t-[4px] rounded-b-[2px]',
        color,
        partial && PARTIAL,
      )}
      style={{ height: `${Math.max(2, (value / max) * BAR_HEIGHT)}px` }}
    />
  )
  const body = (
    <>
      <span
        aria-hidden
        className="flex w-full items-end justify-center gap-0.5"
        style={{ height: BAR_HEIGHT }}
      >
        {empty ? (
          <span className="bg-muted h-1.5 w-3/5 rounded-full" />
        ) : (
          <>
            {bar(month.incomeCents, 'bg-chart-income')}
            {bar(Math.max(0, -month.expenseCents), 'bg-chart-expense')}
          </>
        )}
      </span>
      <span
        aria-hidden
        className={cn(
          'text-xs',
          partial ? 'text-foreground font-semibold' : 'text-muted-foreground',
        )}
      >
        {initial}
      </span>
    </>
  )
  return (
    <li className="min-w-0 flex-1">
      {empty ? (
        <span
          aria-label={label}
          role="img"
          className="flex flex-col items-center gap-1.5"
        >
          {body}
        </span>
      ) : (
        <Link
          to={ROUTES.monthReview}
          search={{ month: month.month }}
          aria-label={label}
          className="hover:bg-muted/60 focus-visible:ring-ring/50 flex flex-col items-center gap-1.5 rounded-md outline-none focus-visible:ring-[3px]"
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
