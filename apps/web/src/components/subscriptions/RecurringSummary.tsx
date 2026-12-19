import { AnswerFigure } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatDayMonth, upcomingDebits } from './format'
import { sectionHeadingId } from './RecurringList'
import { SECTIONS } from './sections'
import type { RecurringGroups } from './format'

export interface RecurringPart {
  key: 'subscriptions' | 'fixed' | 'variable'
  count: number
  yearlyCents: number
  /** Yearly / 12, rounded: what the section header shows. */
  monthlyCents: number
}

/** Items still counted: active and not cancelled as of today. */
export function countedItems(items: readonly RecurringItemDto[]) {
  return items.filter((item) => item.active && !item.ended)
}

/**
 * The page's own split of the recurring debits: subscriptions, other fixed
 * costs, variable costs. The parts do not overlap (a subscription is never
 * counted again as a fixed cost) and each one's monthly amount is its
 * section header's, so they add up to the total shown above them. Empty
 * parts are left out.
 */
function recurringParts(groups: RecurringGroups): RecurringPart[] {
  return (['subscriptions', 'fixed', 'variable'] as const)
    .map((key) => {
      const items = countedItems(groups[key])
      // The owner's part of an item shared with a contact (#359).
      const yearlyCents = items.reduce(
        (sum, item) => sum + item.ownYearlyCostCents,
        0,
      )
      return {
        key,
        count: items.length,
        yearlyCents,
        monthlyCents: Math.round(yearlyCents / 12),
      }
    })
    .filter((part) => part.count > 0)
}

/**
 * The page's answer (#545): what the recurring debits
 * cost each month, the sum of its sections' headers, and what that makes
 * in a year, and the date of the next debit (« A · Une carte par section »:
 * no card of its own). Each section's amount is on its band. Recurring
 * incomes have their own section. Hidden while no debit is counted (no block of 0,00 €).
 */
export function RecurringSummary({
  groups,
  today,
}: {
  groups: RecurringGroups
  today: string
}) {
  const parts = recurringParts(groups)
  if (parts.length === 0) return null
  const next = upcomingDebits(
    [...groups.subscriptions, ...groups.fixed, ...groups.variable],
    today,
  ).at(0)
  const monthlyCents = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearlyCents = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  return (
    <AnswerFigure label="Chaque mois" value={formatCents(monthlyCents)}>
      <p className="text-muted-foreground text-[0.75rem]">
        <span className="text-foreground font-semibold tabular-nums">
          {formatWholeEuros(yearlyCents)}
        </span>{' '}
        par an
        {next !== undefined && (
          <>
            {' · prochain '}
            <span className="text-foreground font-semibold">
              {formatDayMonth(next.date, today)}
            </span>
          </>
        )}
      </p>
      <SectionSplit parts={parts} />
    </AnswerFigure>
  )
}

/** Each part's section on the page, for its colour and anchor. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

/** A line's name: short, so it stays whole on a 320px phone. */
const LINE_LABELS = {
  subscriptions: 'Abonnements',
  fixed: 'Charges fixes',
  variable: 'Variables',
} as const

/** The ring's radius: its circumference is 100, so a share is a length. */
const RING_RADIUS = 15.915
/** Room left between two arcs, out of 100. */
const RING_GAP = 1.5

/**
 * The total split by section (2026-12-19: the owner wanted the top « plus
 * visuel », then names rather than icons, then something smarter than
 * blocks for two or three parts): a ring of the sections' colours beside
 * one line per section, its colour, its name, its amount a month and a
 * chevron; a tap scrolls to that section's card.
 */
function SectionSplit({ parts }: { parts: readonly RecurringPart[] }) {
  const total = Math.max(
    1,
    parts.reduce((sum, part) => sum + part.monthlyCents, 0),
  )
  const gap = parts.length > 1 ? RING_GAP : 0
  let start = 0
  const arcs = parts.map((part) => {
    const share = (part.monthlyCents / total) * 100
    const arc = { key: part.key, start, length: Math.max(0.5, share - gap) }
    start += share
    return arc
  })
  return (
    <div
      className="mt-3 flex items-center gap-4 max-[359px]:gap-2.5"
      data-slot="section-split"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        className="size-[4.5rem] shrink-0 -rotate-90 max-[359px]:hidden"
      >
        {arcs.map((arc) => (
          <circle
            key={arc.key}
            cx="20"
            cy="20"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="6"
            style={{ stroke: PART_SECTIONS[arc.key].color }}
            strokeDasharray={`${arc.length} ${100 - arc.length}`}
            strokeDashoffset={-arc.start}
          />
        ))}
      </svg>
      <ul className="min-w-0 flex-1 space-y-0.5">
        {parts.map((part) => {
          const section = PART_SECTIONS[part.key]
          return (
            <li key={part.key}>
              <a
                href={`#${sectionHeadingId(section.title)}`}
                aria-label={`${section.title} : ${formatWholeEuros(part.monthlyCents)} par mois`}
                className="hover:bg-muted/50 focus-visible:ring-ring/50 rounded-control -mx-1.5 flex min-h-11 items-center gap-2.5 px-1.5 outline-none focus-visible:ring-[3px]"
              >
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-[0.25rem]"
                  style={{ background: section.color }}
                />
                <span
                  aria-hidden="true"
                  className="min-w-0 flex-1 truncate text-[0.75rem] font-medium"
                >
                  {LINE_LABELS[part.key]}
                </span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-[0.75rem] font-bold whitespace-nowrap tabular-nums"
                >
                  {formatWholeEuros(part.monthlyCents)}
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="text-muted-foreground size-4 shrink-0"
                />
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
