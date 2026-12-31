import { AnswerFigure, deep, pale, SplitBar } from '@capi/ui'
import { formatWholeEuros } from '@capi/shared/money'
import type { RecurringGroups } from '@capi/shared/recurring'
import { recurringParts } from '@capi/shared/recurring-page'
import { sectionHeadingId } from './RecurringList'
import { SECTIONS } from './sections'

const BLUE = 'var(--primary)'

/** Each part's section on the page, and its shade of the one blue. */
const PARTS = {
  fixed: { section: SECTIONS.fixed, color: BLUE },
  subscriptions: { section: SECTIONS.subscription, color: pale(BLUE) },
  variable: { section: SECTIONS.variable, color: deep(BLUE) },
} as const

/**
 * The page's answer (#545, redrawn by #1878): what the recurring debits
 * cost each month (the sum of its sections), what that makes in a year, and
 * one bar cut into the sections, each name (its amount under it, so two fit
 * side by side on a phone) leading to its list. No next
 * debit (the dashboard tells it). Hidden while no debit is counted.
 */
export function RecurringSummary({ groups }: { groups: RecurringGroups }) {
  const parts = recurringParts(groups)
  if (parts.length === 0) return null
  const monthlyCents = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearlyCents = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  // The biggest first: the bar reads from what weighs the most.
  const sorted = [...parts].sort((a, b) => b.monthlyCents - a.monthlyCents)
  return (
    <AnswerFigure
      aria-label="Chaque mois"
      className="px-1"
      label="Chaque mois"
      value={formatWholeEuros(monthlyCents)}
      beside={`${formatWholeEuros(yearlyCents)} par an`}
    >
      <SplitBar
        size="lg"
        parts={sorted.map((part) => ({
          key: part.key,
          value: part.monthlyCents,
          color: PARTS[part.key].color,
        }))}
      />
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        {sorted.map((part) => {
          const { section, color } = PARTS[part.key]
          return (
            <li key={part.key}>
              <a
                href={`#${sectionHeadingId(section.title)}`}
                className="focus-visible:ring-ring/50 flex min-h-[44px] items-baseline gap-1.5 rounded-md text-xs leading-tight whitespace-nowrap no-underline outline-none focus-visible:ring-[3px]"
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span>
                  <span className="text-muted-foreground block">
                    {section.title}
                  </span>
                  <span className="block text-sm font-semibold tabular-nums">
                    {formatWholeEuros(part.monthlyCents)}
                  </span>
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </AnswerFigure>
  )
}
