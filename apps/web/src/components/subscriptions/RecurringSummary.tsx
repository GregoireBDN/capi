import { AnswerFigure, textOn } from '@capi/ui'
import { formatWholeEuros } from '@capi/shared/money'
import type { RecurringGroups } from '@capi/shared/recurring'
import { recurringParts } from '@capi/shared/recurring-page'
import type { RecurringPart } from '@capi/shared/recurring-page'
import { barTextSize } from '#/components/amount'
import { sectionHeadingId } from './RecurringList'
import { SECTIONS } from './sections'

/** Each part's section on the page. */
const PARTS = {
  fixed: SECTIONS.fixed,
  subscriptions: SECTIONS.subscription,
  variable: SECTIONS.variable,
} as const

/** Around a part's words, its icon included, in px. */
const AROUND = 44

/**
 * The page's answer (#545, redrawn by #1878): what the recurring debits
 * cost each month (the sum of its sections), what that makes in a year, and
 * one thick bar cut into the sections. No next debit (the dashboard tells
 * it). Hidden while no debit is counted.
 */
export function RecurringSummary({ groups }: { groups: RecurringGroups }) {
  const parts = recurringParts(groups)
  if (parts.length === 0) return null
  const monthlyCents = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearlyCents = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  return (
    <AnswerFigure
      aria-label="Chaque mois"
      className="px-1"
      label="Chaque mois"
      value={formatWholeEuros(monthlyCents)}
      beside={`${formatWholeEuros(yearlyCents)} par an`}
    >
      {/* The biggest first: the bar reads from what weighs the most. */}
      <SectionBar
        parts={[...parts].sort((a, b) => b.monthlyCents - a.monthlyCents)}
      />
    </AnswerFigure>
  )
}

/**
 * The thick bar (#1878, the owner: « une grosse barre avec les chiffres à
 * l'intérieur plutôt qu'une légende »): each section in its colour with its
 * icon and its amount, its name too where there is room, a tap going to its
 * list. The app's is in `Summary`.
 */
function SectionBar({ parts }: { parts: readonly RecurringPart[] }) {
  const amounts = parts.map((part) => formatWholeEuros(part.monthlyCents))
  return (
    <div className="@container">
      <ul
        className="flex h-[52px] gap-[4px] font-semibold whitespace-nowrap tabular-nums"
        style={{ fontSize: barTextSize(amounts, 16, AROUND) }}
      >
        {parts.map(({ key, monthlyCents }, index) => {
          const { title, color, icon } = PARTS[key]
          return (
            <li
              key={key}
              className="group flex min-w-max"
              style={{ flex: `${monthlyCents} 1 0%` }}
            >
              <a
                href={`#${sectionHeadingId(title)}`}
                aria-label={`${title} : ${amounts[index]} par mois`}
                className="focus-visible:ring-ring/50 flex flex-1 items-center justify-center gap-[0.35em] rounded-[12px] px-[0.6em] no-underline outline-none group-first:rounded-l-[18px] group-last:rounded-r-[18px] focus-visible:ring-[3px] [&_svg]:size-[1.15em] [&_svg]:shrink-0"
                style={{ backgroundColor: color, color: textOn(color) }}
              >
                {icon}
                <span className="hidden @[680px]:inline">{title}</span>
                {amounts[index]}
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
