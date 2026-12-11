import {
  Alert,
  AlertDescription,
  AlertTitle,
  AnswerFigure,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarRangeIcon,
  LandmarkIcon,
  PiggyBankIcon,
  RepeatIcon,
  TargetIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type {
  YearCategoryDto,
  YearMonthDto,
  YearReviewDto,
} from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { SpendingCategoryIcon } from '#/components/spending/SpendingCategoryIcon'
import { OTHER_COLOR } from '#/components/spending/labels'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { ROUTES } from '#/lib/routes'
import { YearNavigator } from './YearNavigator'
import { yearReviewQuery } from './queries'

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
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarRangeIcon />
            </EmptyMedia>
            <EmptyTitle>Pas d’opérations en {data.period.year}</EmptyTitle>
            <EmptyDescription>
              Importe un relevé pour voir l’année.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-4">
          <SavedAnswer data={data} />
          <MonthBars data={data} />
          <Categories data={data} />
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

/** « au 28 nov. » after a comparison with a partial year. */
function sameDays(data: YearReviewDto): string {
  return data.period.status === 'partial' && data.period.previousUntil
    ? `, au ${formatShortDay(data.period.previousUntil)}`
    : ''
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
      icon={<PiggyBankIcon />}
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
          <div
            role="img"
            aria-label={`Reçu ${formatWholeEuros(income)} : dépensé ${formatWholeEuros(spent)}, économisé ${formatWholeEuros(Math.max(0, saved))}`}
            className="bg-chart-expense flex h-2.5 justify-end overflow-hidden rounded-full"
          >
            <div
              className="bg-chart-income h-full"
              style={{ width: `${keptShare * 100}%` }}
            />
          </div>
          <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <Legend className="bg-chart-expense">
              Dépensé {formatWholeEuros(spent)}
            </Legend>
            <Legend className="bg-chart-income">
              Reçu {formatWholeEuros(income)}
            </Legend>
          </p>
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

function Legend({
  className,
  children,
}: {
  className: string
  children: ReactNode
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className={cn('size-2.5 rounded-[3px]', className)} />
      {children}
    </span>
  )
}

function Section({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <Card size="sm" className="min-w-0">
      <CardHeader className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {aside}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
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
    <Section title="Mois par mois">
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
      <p className="text-muted-foreground mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <Legend className="bg-chart-income">Revenus</Legend>
        <Legend className="bg-chart-expense">Dépenses</Legend>
        {partial && (
          <Legend className={cn('bg-muted-foreground/60', PARTIAL)}>
            Mois en cours
          </Legend>
        )}
      </p>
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

function Categories({ data }: { data: YearReviewDto }) {
  if (data.categories.length === 0) return null
  const max = data.categories[0].spentCents
  return (
    <Section title="Ce qui a coûté le plus">
      <ul className="space-y-1">
        {data.categories.map((category) => (
          <CategoryRow
            key={category.categoryId ?? 'none'}
            category={category}
            max={max}
          />
        ))}
        {data.otherCents > 0 && (
          <li className="flex min-h-11 items-center gap-3 py-1.5">
            <SpendingCategoryIcon item="other" />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="text-muted-foreground">Autres</span>
              <span className="whitespace-nowrap tabular-nums">
                {formatWholeEuros(data.otherCents)}
              </span>
            </span>
          </li>
        )}
      </ul>
      {data.biggestIncrease && (
        <Increase data={data} category={data.biggestIncrease} />
      )}
    </Section>
  )
}

function CategoryRow({
  category,
  max,
}: {
  category: YearCategoryDto
  max: number
}) {
  const color = category.color ?? OTHER_COLOR
  return (
    <li className="flex min-h-11 items-center gap-3 py-1.5">
      <SpendingCategoryIcon item={category} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-medium">
          <span className="break-words">
            {category.name ?? 'Sans catégorie'}
          </span>
          <span className="whitespace-nowrap tabular-nums">
            {formatWholeEuros(category.spentCents)}
          </span>
        </span>
        <span aria-hidden className="bg-muted block h-1.5 rounded-full">
          <span
            className="block h-full rounded-full"
            style={{
              width: `${(category.spentCents / max) * 100}%`,
              backgroundColor: color,
            }}
          />
        </span>
      </span>
    </li>
  )
}

function Increase({
  data,
  category,
}: {
  data: YearReviewDto
  category: YearCategoryDto
}) {
  return (
    <div
      data-slot="year-increase"
      className="bg-chart-delta-bad/8 mt-3 flex items-center gap-3 rounded-xl p-3"
    >
      <SpendingCategoryIcon item={category} />
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-xs">
          Ce qui a le plus augmenté
        </p>
        <p className="text-sm font-semibold break-words">
          {category.name ?? 'Sans catégorie'}
        </p>
        <p className="text-muted-foreground text-xs">
          {formatWholeEuros(category.spentCents)} contre{' '}
          {formatWholeEuros(category.previousSpentCents)} en{' '}
          {data.period.previousYear}
          {sameDays(data)}
        </p>
      </div>
      <span className="text-chart-delta-bad inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap">
        <TrendingUpIcon aria-hidden className="size-4" />
        {formatWholeEuros(category.deltaCents)}
      </span>
    </div>
  )
}

function Tile({
  icon,
  label,
  value,
  note,
  to,
  noteClassName,
}: {
  icon: ReactNode
  label: string
  value: string
  note: string
  to: string
  noteClassName?: string
}) {
  return (
    <Link
      to={to}
      className="glass-card rounded-card focus-visible:ring-ring/50 block min-w-0 p-3 outline-none focus-visible:ring-[3px]"
    >
      <span className="text-muted-foreground flex flex-col gap-1 text-xs [&_svg]:size-4">
        {icon}
        {label}
      </span>
      <span className="mt-1 block text-lg font-semibold whitespace-nowrap tabular-nums">
        {value}
      </span>
      <span
        className={cn('text-muted-foreground block text-xs', noteClassName)}
      >
        {note}
      </span>
    </Link>
  )
}

function Tiles({ data }: { data: YearReviewDto }) {
  const { netWorth, recurring, envelopes } = data
  const tiles: ReactNode[] = []
  if (netWorth.endCents !== null) {
    const delta =
      netWorth.startCents === null
        ? null
        : netWorth.endCents - netWorth.startCents
    tiles.push(
      <Tile
        key="net-worth"
        icon={<LandmarkIcon className="text-chart-savings" />}
        label="Patrimoine"
        value={formatWholeEuros(netWorth.endCents)}
        note={
          delta === null
            ? `au ${formatShortDay(netWorth.endDate)}`
            : `${formatSignedWholeEuros(delta)} depuis janv.`
        }
        noteClassName={
          delta === null
            ? undefined
            : delta >= 0
              ? 'text-chart-delta-good font-semibold'
              : 'text-chart-delta-bad font-semibold'
        }
        to={ROUTES.netWorth}
      />,
    )
  }
  if (recurring && recurring.count > 0) {
    tiles.push(
      <Tile
        key="recurring"
        icon={<RepeatIcon className="text-violet-600" />}
        label="Abonnements"
        value={formatWholeEuros(recurring.yearlyCents)}
        note="par an"
        to={ROUTES.subscriptions}
      />,
    )
  }
  if (envelopes && envelopes.withTargetCount > 0) {
    tiles.push(
      <Tile
        key="envelopes"
        icon={<TargetIcon className="text-teal-600" />}
        label="Enveloppes"
        value={`${envelopes.reachedCount} sur ${envelopes.withTargetCount}`}
        note="atteintes"
        to={ROUTES.reserves}
      />,
    )
  }
  if (tiles.length === 0) return null
  // The net worth across the row, the others two by two (three would not
  // fit their amounts on a phone).
  return (
    <div className="grid grid-cols-1 items-start gap-2.5 @min-[340px]:grid-cols-2 @min-[340px]:[&>:first-child:nth-last-child(odd)]:col-span-2">
      {tiles}
    </div>
  )
}
