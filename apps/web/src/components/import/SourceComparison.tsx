import { currentDay } from '@capi/shared/calendar'
import { formatForeign } from '@capi/shared/import-preview'
import {
  balanceWords,
  comparedMonthName,
  comparisonNames,
  comparisonSpoken,
  comparisonTotals,
  onlyInCapiLine,
} from '@capi/shared/source-comparison'
import type { ComparisonCounts } from '@capi/shared/source-comparison'
import { Amount, Button, Card, IconDisc, ItemRow, SplitBar, cn } from '@capi/ui'
import {
  ArrowRightIcon,
  CheckIcon,
  CircleHelpIcon,
  PenLineIcon,
  SmartphoneIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useId } from 'react'
import type {
  ComparedMonthDto,
  ImportDetailDto,
  OnlyInCapiDto,
  SourceComparisonDto,
} from '#/api'
import { SectionTitle } from '#/components/shared'

type Names = Record<keyof ComparisonCounts, string>

const BOTH = 'var(--chart-3)'
const SOURCE = 'var(--chart-1)'
const CAPI = 'var(--chart-4)'

/** The two circles and their shared part, in the drawing's own units. */
const CIRCLES = { source: 112, capi: 232, middle: 100, radius: 98 }
const COLUMNS = 'grid grid-cols-[37%_26%_37%] text-center'

const ORIGIN_ICONS = {
  imported: CircleHelpIcon,
  typed: PenLineIcon,
  captured: SmartphoneIcon,
}

/**
 * What each side holds, as two circles: the bank or the file on the left,
 * Capi on the right, what both hold where they cross.
 */
function Circles({
  counts,
  names,
}: {
  counts: ComparisonCounts
  names: Names
}) {
  const crossing = useId()
  const { source, capi, middle, radius } = CIRCLES
  const figure = cn(
    'font-figure leading-none tabular-nums',
    counts.both > 999 ? 'text-[9cqw]' : 'text-[12cqw]',
  )
  return (
    <div
      role="img"
      aria-label={comparisonSpoken(counts, names)}
      className="@container mx-auto w-[344px] max-w-full"
    >
      <div className="relative aspect-[344/200]">
        <svg viewBox="0 0 344 200" className="absolute inset-0">
          <clipPath id={crossing}>
            <circle cx={source} cy={middle} r={radius} />
          </clipPath>
          <g fillOpacity={0.22}>
            <circle cx={source} cy={middle} r={radius} fill={SOURCE} />
            <circle cx={capi} cy={middle} r={radius} fill={CAPI} />
          </g>
          <circle
            cx={capi}
            cy={middle}
            r={radius}
            fill={BOTH}
            clipPath={`url(#${crossing})`}
          />
        </svg>
        <div className={cn(COLUMNS, 'absolute inset-0 items-center')}>
          <span className={figure}>{counts.onlyInSource}</span>
          <span className={cn(figure, 'text-white')}>{counts.both}</span>
          <span className={figure}>{counts.onlyInCapi}</span>
        </div>
      </div>
      <div className={cn(COLUMNS, 'mt-3 text-xs leading-tight font-semibold')}>
        <span>{names.onlyInSource}</span>
        <span className="text-muted-foreground">{names.both}</span>
        <span>{names.onlyInCapi}</span>
      </div>
    </div>
  )
}

/** « Solde juste » or « Écart de 12,40 € »; nothing when none is known. */
function Balance({ gapCents }: { gapCents: number | null }) {
  const words = balanceWords(gapCents)
  if (!words) return null
  const agrees = gapCents === 0
  const Icon = agrees ? CheckIcon : TriangleAlertIcon
  return (
    <span
      className={cn(
        'flex items-center gap-1 text-sm font-semibold whitespace-nowrap max-[360px]:text-xs',
        agrees
          ? 'text-success-foreground dark:text-success'
          : 'text-warning-foreground dark:text-warning',
      )}
    >
      <Icon aria-hidden className="size-4" />
      {words}
    </span>
  )
}

function MonthCard({
  month,
  names,
}: {
  month: ComparedMonthDto
  names: Names
}) {
  return (
    <Card className="gap-3 px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="font-semibold">
          {comparedMonthName(month.month, currentDay().slice(0, 4))}
        </span>
        <Balance gapCents={month.balanceGapCents} />
      </div>
      <SplitBar
        size="lg"
        label={comparisonSpoken(month, names)}
        parts={[
          { key: 'both', value: month.both, color: BOTH },
          { key: 'source', value: month.onlyInSource, color: SOURCE },
          { key: 'capi', value: month.onlyInCapi, color: CAPI },
        ]}
      />
    </Card>
  )
}

/** An operation the new source does not have: kept, shown to be checked. */
function OnlyInCapiRow({ operation }: { operation: OnlyInCapiDto }) {
  const Icon = ORIGIN_ICONS[operation.origin]
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color={CAPI} tone="tint" size="lg">
          <Icon />
        </IconDisc>
      }
      title={operation.label}
      subtitle={onlyInCapiLine(operation, currentDay().slice(0, 4))}
      amount={
        operation.foreign ? (
          <span className="font-semibold">
            {formatForeign(operation.foreign)}
          </span>
        ) : (
          <Amount cents={operation.amountCents} className="font-semibold" />
        )
      }
    />
  )
}

/**
 * The step before a statement when an account changes its source (#1526,
 * « Deux ronds »): what both sides hold, each month they both cover with
 * whether its balance agrees, then what only Capi has. It writes nothing:
 * « Continuer » leads to the statement, the one place that confirms.
 */
export function SourceComparison({
  detail,
  comparison,
  onContinue,
}: {
  detail: ImportDetailDto
  comparison: SourceComparisonDto
  onContinue: () => void
}) {
  const names = comparisonNames(detail)
  const { months, onlyInCapi } = comparison
  return (
    <div className="space-y-6">
      <Circles counts={comparisonTotals(months)} names={names} />
      <ul className="space-y-2">
        {months.map((month) => (
          <li key={month.month}>
            <MonthCard month={month} names={names} />
          </li>
        ))}
      </ul>
      {onlyInCapi.length > 0 && (
        <section className="space-y-2">
          <SectionTitle
            title={names.onlyInCapi}
            end={
              <span className="text-muted-foreground tabular-nums">
                {onlyInCapi.length}
              </span>
            }
          />
          <ul className="space-y-2">
            {onlyInCapi.map((operation) => (
              <li key={operation.id}>
                <OnlyInCapiRow operation={operation} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div
        data-sticky-bottom-bar
        className="glass-panel short-screen:py-2 rounded-card sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 p-2"
      >
        <Button className="min-h-12 w-full" onClick={onContinue}>
          Continuer
          <ArrowRightIcon aria-hidden />
        </Button>
      </div>
    </div>
  )
}
