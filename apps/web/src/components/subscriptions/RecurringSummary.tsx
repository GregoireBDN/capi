import { formatWholeEuros } from '@capi/shared/money'
import { sectionHeadingId } from './RecurringList'
import { walletFill } from './wallet'
import { SECTIONS } from './sections'
import { ArchFigure } from '#/components/shared'
import type { RecurringGroups } from '@capi/shared/recurring'
import { recurringParts } from '@capi/shared/recurring-page'
import type { RecurringPart } from '@capi/shared/recurring-page'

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
  return (
    // « 4 · Jauge » with the Néon's halo (2026-12-19): a half ring of the
    // sections' colours, the total under its arch, a tile per section.
    <section
      data-slot="answer-figure"
      aria-label="Chaque mois"
      className="space-y-4"
    >
      <ArchFigure
        label="Total par mois"
        value={formatWholeEuros(monthlyCents)}
        parts={parts.map((part) => ({
          key: part.key,
          value: part.monthlyCents,
          color: PART_SECTIONS[part.key].color,
        }))}
      >
        <span className="text-muted-foreground mt-1 block text-[0.625rem] whitespace-nowrap">
          par mois ·{' '}
          <span className="text-foreground font-semibold tabular-nums">
            {formatWholeEuros(yearlyCents)}
          </span>{' '}
          par an
        </span>
      </ArchFigure>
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
