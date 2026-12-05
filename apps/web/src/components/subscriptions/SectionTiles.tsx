import { ChoiceTiles } from '@capi/ui'
import type { ChoiceTileOption } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'

/** Where a debit is shown on Abonnements (#767): one choice. */
export type RecurringSection = 'subscription' | 'fixed' | 'variable'

export function sectionOf(
  item: Pick<RecurringItemDto, 'isSubscription' | 'isFixedCost'>,
): RecurringSection {
  if (item.isSubscription) return 'subscription'
  return item.isFixedCost ? 'fixed' : 'variable'
}

/** Each section's colour, the same on its tile and on the page. */
export const SECTION_COLORS: Record<RecurringSection, string> = {
  subscription: 'var(--chart-7)',
  fixed: 'var(--chart-1)',
  variable: 'var(--chart-4)',
}

const LABELS: Record<RecurringSection, string> = {
  subscription: 'Abonnement',
  fixed: 'Charge fixe',
  variable: 'Variable',
}

const SECTIONS: readonly RecurringSection[] = [
  'subscription',
  'fixed',
  'variable',
]

/**
 * A disc of the section's colour with its initial, like the page's
 * monograms (#767).
 */
function Disc({ section }: { section: RecurringSection }) {
  return (
    <span
      className="grid size-7 place-items-center rounded-full text-[15px] font-bold text-white"
      style={{ background: SECTION_COLORS[section] }}
    >
      {/* Centred on its ink (#563). */}
      <span className="cap-trim">{LABELS[section][0]}</span>
    </span>
  )
}

const TILES: readonly ChoiceTileOption<RecurringSection>[] = SECTIONS.map(
  (section) => ({
    value: section,
    label: LABELS[section],
    color: SECTION_COLORS[section],
    icon: <Disc section={section} />,
  }),
)

export function SectionTiles({
  value,
  onValueChange,
}: {
  value: RecurringSection
  onValueChange: (value: RecurringSection) => void
}) {
  return (
    <ChoiceTiles
      aria-label="Rangé dans"
      options={TILES}
      value={value}
      onValueChange={onValueChange}
      // Whole labels down to a 320px phone.
      className="[&_[data-slot=choice-tile]]:px-0 [&_[data-slot=choice-tile]]:text-[clamp(13px,calc(4.3vw_-_1.8px),15px)]"
    />
  )
}
