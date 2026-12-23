import type { RecurringItemDto } from '#/api/types.gen'
import { useId } from 'react'
import { formatWholeEuros } from '@capi/shared/money'
import { sectionHeadingId } from './RecurringList'
import { walletFill } from './wallet'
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
 * colours (a gauge), what that makes in a year, and a tile per section;
 * no next debit (the dashboard tells it). Hidden while
 * no debit is counted (no ring of 0 €).
 */
export function RecurringSummary({ groups }: { groups: RecurringGroups }) {
  const parts = recurringParts(groups)
  if (parts.length === 0) return null
  const monthlyCents = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearlyCents = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  // The biggest part lends its colour to the halo.
  const lead = parts.reduce((big, part) =>
    part.monthlyCents > big.monthlyCents ? part : big,
  )
  return (
    // « 4 · Jauge » with the Néon's halo (2026-12-19): a half ring of the
    // sections' colours, the total under its arch, a tile per section.
    <section
      data-slot="answer-figure"
      aria-label="Chaque mois"
      className="space-y-4"
    >
      <div className="relative mx-auto aspect-[40/22] w-full max-w-[16rem]">
        <SectionGauge parts={parts} glow={PART_SECTIONS[lead.key].color} />
        <div className="absolute inset-x-0 bottom-0 text-center">
          <span className="font-figure block text-[2.625rem] leading-none whitespace-nowrap max-[359px]:text-[2.25rem]">
            {formatWholeEuros(monthlyCents)}
          </span>
          <span className="text-muted-foreground mt-1 block text-[0.625rem] whitespace-nowrap">
            par mois ·{' '}
            <span className="text-foreground font-semibold tabular-nums">
              {formatWholeEuros(yearlyCents)}
            </span>{' '}
            par an
          </span>
        </div>
      </div>
      <SectionTiles parts={parts} total={monthlyCents} />
    </section>
  )
}

/** Each part's section on the page, for its colour and anchor. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

/** A tile's name: short, so it stays whole on a 320px phone. */
const TILE_LABELS = {
  subscriptions: 'Abonnements',
  fixed: 'Charges fixes',
  variable: 'Variables',
} as const

/** The ring's radius: its circumference is 100, so a share is a length. */
const RING_RADIUS = 15.915
/** Room left between two arcs, out of 100. */
const RING_GAP = 1.2
/** The gauge is the top half of the ring: 50 of its 100. */
const HALF = 50
const RING_WIDTH = 5.5

/**
 * The gauge: a half ring from left to right over the top, one arc per
 * section as long as its share, a gap between.
 */
function SectionGauge({
  parts,
  glow,
}: {
  parts: readonly RecurringPart[]
  /** The Néon's halo, in the biggest section's colour. */
  glow: string
}) {
  const id = useId()
  const total = Math.max(
    1,
    parts.reduce((sum, part) => sum + part.monthlyCents, 0),
  )
  const gap = parts.length > 1 ? RING_GAP : 0
  let start = 0
  const arcs = parts.map((part, index) => {
    const share = (part.monthlyCents / total) * HALF
    // A gap after each arc but the last, so both ends of the gauge stay
    // square.
    const room = index < parts.length - 1 ? gap : 0
    const arc = { key: part.key, start, length: Math.max(1.5, share - room) }
    start += share
    return arc
  })
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 22"
      data-slot="section-gauge"
      className="relative size-full overflow-visible"
      style={{
        filter: `drop-shadow(0 0.5rem 1.25rem color-mix(in oklab, ${glow} 45%, transparent))`,
      }}
    >
      <defs>
        {/* Each arc lighter at its start, deeper at its end. */}
        {arcs.map((arc) => {
          const color = PART_SECTIONS[arc.key].color
          return (
            <linearGradient
              key={arc.key}
              id={`${id}-${arc.key}`}
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop
                offset="0"
                style={{
                  stopColor: `color-mix(in oklab, ${color} 65%, white)`,
                }}
              />
              <stop
                offset="1"
                style={{
                  stopColor: `color-mix(in oklab, ${color} 85%, black)`,
                }}
              />
            </linearGradient>
          )
        })}
      </defs>
      {arcs.map((arc) => (
        <circle
          key={arc.key}
          cx="20"
          cy="20"
          r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_WIDTH}
          stroke={`url(#${id}-${arc.key})`}
          strokeDasharray={`${arc.length} ${100 - arc.length}`}
          strokeDashoffset={-(HALF + arc.start)}
        />
      ))}
    </svg>
  )
}

/**
 * A tile per section under the gauge, side by side: its share on a square
 * of its band's fill, its name and its amount a month; a tap scrolls to
 * that section's card.
 */
function SectionTiles({
  parts,
  total,
}: {
  parts: readonly RecurringPart[]
  total: number
}) {
  return (
    <ul className="flex gap-2">
      {parts.map((part) => {
        const section = PART_SECTIONS[part.key]
        const share = Math.round((part.monthlyCents / Math.max(1, total)) * 100)
        return (
          <li key={part.key} className="min-w-0 flex-1">
            <a
              href={`#${sectionHeadingId(section.title)}`}
              aria-label={`${section.title} : ${formatWholeEuros(part.monthlyCents)} par mois, ${share} %`}
              className="focus-visible:ring-ring/50 block min-w-0 rounded-[1.125rem] p-2.5 text-white outline-none focus-visible:ring-[3px] active:scale-[0.98] motion-safe:transition-transform"
              style={{
                background: walletFill(section.color),
                boxShadow: `0 0.6rem 1.2rem -0.7rem color-mix(in oklab, ${section.color} 80%, transparent)`,
              }}
            >
              {/* « 2 · Tuiles couleur » (2026-12-19): its band's fill, icon
                  and share, then its name and amount. */}
              <span
                aria-hidden="true"
                className="flex items-center justify-between gap-2"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-[0.5rem] bg-white/20 [&_svg]:size-4">
                  {section.icon}
                </span>
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[0.5625rem] font-bold tabular-nums">
                  {share} %
                </span>
              </span>
              <span aria-hidden="true" className="mt-2 block min-w-0">
                <span className="block truncate text-[0.625rem] text-white/90">
                  {TILE_LABELS[part.key]}
                </span>
                <span className="font-figure block text-[1.5rem] leading-none whitespace-nowrap">
                  {formatWholeEuros(part.monthlyCents)}
                </span>
              </span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
