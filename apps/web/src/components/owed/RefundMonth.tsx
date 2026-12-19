import { AnswerFigure, cn } from '@capi/ui'
import { formatCents } from '#/lib/money'
import { shortCents } from './DebtArrows'
import { beforeTitle, monthWord, shortDay } from './format'
import type { TransferRecap } from './transfer-recap'

/** The refund in three parts, signed for the owner (+ they owe him). */
export interface RefundParts {
  before: number
  month: number
  coming: number
  /** The last ticked charge's day, `YYYY-MM-DD`. */
  dueOn: string | null
}

export function refundParts(recap: TransferRecap): RefundParts {
  return {
    before: recap.beforeCents,
    month: recap.netCents - recap.beforeCents - recap.tickedCents,
    coming: recap.tickedCents,
    dueOn:
      recap.ticked
        .map((line) => line.date)
        .sort()
        .at(-1) ?? null,
  }
}

const SHADES = {
  good: [
    'bg-emerald-700 dark:bg-emerald-300',
    'bg-emerald-500 dark:bg-emerald-500',
    'bg-emerald-500/30 dark:bg-emerald-400/30',
  ],
  owe: [
    'bg-orange-700 dark:bg-orange-300',
    'bg-orange-500 dark:bg-orange-500',
    'bg-orange-500/30 dark:bg-orange-400/30',
  ],
} as const

/**
 * A part's colour, the same in the bar, its legend and its panel: green
 * when it is owed to the owner, orange when he owes it, a shade per period.
 */
export function shadeOf(index: 0 | 1 | 2, cents: number): string {
  return SHADES[cents < 0 ? 'owe' : 'good'][index]
}

/**
 * The refund's head (#1213, the owner, 2026-12-19: « on est en décembre,
 * elle me doit tant »): who owes whom at the month's end as the big figure,
 * on the page (never in a card, direction E), then the bar of what it is
 * made of: what was left from before the month, the month itself, the
 * charges to come ticked, like Budget's bar.
 */
export function MonthFigure({
  name,
  month,
  recap,
}: {
  name: string
  /** `YYYY-MM`, the current month in Paris. */
  month: string
  recap: TransferRecap
}) {
  const net = recap.netCents
  const { dueOn } = refundParts(recap)
  // A charge ticked next month: the figure holds until that day.
  const end =
    dueOn !== null && dueOn.slice(0, 7) > month
      ? `D’ici le ${shortDay(dueOn)}`
      : `Fin ${monthWord(month)}`
  return (
    <AnswerFigure
      label={
        net === 0
          ? `${end}, rien à rembourser`
          : net > 0
            ? `${end}, ${name} vous doit`
            : `${end}, vous devez à ${name}`
      }
      value={formatCents(Math.abs(net))}
      tone={net > 0 ? 'good' : 'neutral'}
    >
      <MonthBar recap={recap} month={month} />
    </AnswerFigure>
  )
}

function MonthBar({ recap, month }: { recap: TransferRecap; month: string }) {
  const parts = refundParts(recap)
  const values = [parts.before, parts.month, parts.coming]
  const items = [
    { label: beforeTitle(`${month}-01`), cents: parts.before },
    { label: `En ${monthWord(month)}`, cents: parts.month },
    {
      label: parts.dueOn ? `Prévu le ${shortDay(parts.dueOn)}` : 'À venir',
      cents: parts.coming,
    },
  ]
  // One part alone is the figure again: no bar.
  if (values.filter((cents) => cents !== 0).length < 2) return null
  return (
    <div className="space-y-2">
      <span
        aria-hidden
        className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
      >
        {values.map((cents, index) =>
          cents === 0 ? null : (
            <span
              key={index}
              className={cn(
                'min-w-1.5 rounded-full',
                shadeOf(index as 0 | 1 | 2, values[index]),
              )}
              style={{ flexGrow: Math.abs(cents), flexBasis: 0 }}
            />
          ),
        )}
      </span>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {items.map((item, index) =>
          item.cents === 0 ? null : (
            <li key={item.label} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  'size-2.5 rounded-full',
                  shadeOf(index as 0 | 1 | 2, values[index]),
                )}
              />
              <span className="text-muted-foreground">{item.label}</span>
              <span className="font-semibold tabular-nums">
                {item.cents < 0 ? '−' : '+'}
                {shortCents(Math.abs(item.cents))}
              </span>
            </li>
          ),
        )}
      </ul>
    </div>
  )
}
