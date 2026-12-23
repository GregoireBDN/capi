import { IconDisc, OptionRow } from '@capi/ui'
import type { RecurringItemDto } from '#/api/types.gen'

/** Where a debit is shown on Abonnements (#767): one choice. */
export type RecurringSection = 'subscription' | 'fixed' | 'variable'

export function sectionOf(
  item: Pick<RecurringItemDto, 'isSubscription' | 'isFixedCost'>,
): RecurringSection {
  if (item.isSubscription) return 'subscription'
  return item.isFixedCost ? 'fixed' : 'variable'
}

/** Each section's colour, the same in the editor and on the page. */
export const SECTION_COLORS: Record<RecurringSection, string> = {
  subscription: 'var(--chart-7)',
  fixed: 'var(--chart-1)',
  variable: 'var(--chart-4)',
}

export const SECTION_LABELS: Record<RecurringSection, string> = {
  subscription: 'Abonnement',
  fixed: 'Charge fixe',
  variable: 'Variable',
}

const SECTIONS: readonly RecurringSection[] = [
  'subscription',
  'fixed',
  'variable',
]

/** « Rangé dans » (#767, its own screen since #1253): a tap chooses. */
export function SectionChoice({
  value,
  onPick,
}: {
  value: RecurringSection
  onPick: (value: RecurringSection) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Rangé dans"
      className="card-surface overflow-hidden rounded-card py-1.5"
    >
      {SECTIONS.map((section) => (
        <OptionRow
          key={section}
          tone="tint"
          selected={value === section}
          leading={
            <IconDisc
              color={SECTION_COLORS[section]}
              monogram={SECTION_LABELS[section]}
              size="lg"
            />
          }
          label={SECTION_LABELS[section]}
          onClick={() => onPick(section)}
        />
      ))}
    </div>
  )
}
