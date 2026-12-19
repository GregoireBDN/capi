import type { RecurringItemDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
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
 * The page's answer (#545): what the recurring debits cost each month
 * (the sum of its sections' bands) in the middle of a ring of their
 * colours, what that makes in a year, a chip per section, and the date of
 * the next debit. Recurring incomes have their own section. Hidden while
 * no debit is counted (no ring of 0 €).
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
    // « A · Anneau » (2026-12-19): the total in the middle of a ring of
    // the sections' colours, one chip per section under it.
    <section
      data-slot="answer-figure"
      aria-label="Chaque mois"
      className="space-y-3"
    >
      <div className="relative mx-auto size-[11rem] max-[359px]:size-[9.5rem]">
        <SectionRing parts={parts} />
        <div className="absolute inset-0 grid place-content-center text-center">
          <span className="text-muted-foreground block text-[0.6875rem]">
            par mois
          </span>
          <span className="font-figure block text-[2.75rem] leading-none whitespace-nowrap max-[359px]:text-[2.25rem]">
            {formatWholeEuros(monthlyCents)}
          </span>
          <span className="text-muted-foreground mt-1 block text-[0.6875rem]">
            <span className="text-foreground font-semibold tabular-nums">
              {formatWholeEuros(yearlyCents)}
            </span>{' '}
            par an
          </span>
        </div>
      </div>
      <SectionChips parts={parts} />
      {next !== undefined && (
        <p className="text-muted-foreground text-center text-[0.6875rem]">
          Prochain prélèvement le{' '}
          <span className="text-foreground font-semibold">
            {formatDayMonth(next.date, today)}
          </span>
        </p>
      )}
    </section>
  )
}

/** Each part's section on the page, for its colour and anchor. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

/** A chip's name: short, so it stays whole on a 320px phone. */
const CHIP_LABELS = {
  subscriptions: 'Abonnements',
  fixed: 'Charges fixes',
  variable: 'Variables',
} as const

/** The ring's radius: its circumference is 100, so a share is a length. */
const RING_RADIUS = 15.915
/** Room left between two arcs, out of 100. */
const RING_GAP = 2.5

/** The ring: one arc per section, as long as its share, a gap between. */
function SectionRing({ parts }: { parts: readonly RecurringPart[] }) {
  const total = Math.max(
    1,
    parts.reduce((sum, part) => sum + part.monthlyCents, 0),
  )
  const gap = parts.length > 1 ? RING_GAP : 0
  let start = 0
  const arcs = parts.map((part) => {
    const share = (part.monthlyCents / total) * 100
    const arc = { key: part.key, start, length: Math.max(0.8, share - gap) }
    start += share
    return arc
  })
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      data-slot="section-ring"
      className="size-full -rotate-90"
    >
      {arcs.map((arc) => (
        <circle
          key={arc.key}
          cx="20"
          cy="20"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="4"
          style={{ stroke: PART_SECTIONS[arc.key].color }}
          strokeDasharray={`${arc.length} ${100 - arc.length}`}
          strokeDashoffset={-arc.start - gap / 2}
        />
      ))}
    </svg>
  )
}

/**
 * One line per section under the ring, no card around (two chips did not
 * fit side by side on a phone): its colour, its name, its amount a
 * month; a tap scrolls to that section's card.
 */
function SectionChips({ parts }: { parts: readonly RecurringPart[] }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-0">
      {parts.map((part) => {
        const section = PART_SECTIONS[part.key]
        return (
          <li key={part.key}>
            <a
              href={`#${sectionHeadingId(section.title)}`}
              aria-label={`${section.title} : ${formatWholeEuros(part.monthlyCents)} par mois`}
              className="focus-visible:ring-ring/50 -mx-1 flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[0.625rem] whitespace-nowrap outline-none focus-visible:ring-[3px]"
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-[0.25rem]"
                style={{ background: section.color }}
              />
              <span aria-hidden="true">{CHIP_LABELS[part.key]}</span>
              <span aria-hidden="true" className="font-bold tabular-nums">
                {formatWholeEuros(part.monthlyCents)}
              </span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
