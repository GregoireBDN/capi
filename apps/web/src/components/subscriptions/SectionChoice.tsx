import { IconDisc, OptionRow } from '@capi/ui'
import { RECURRING_SECTIONS, SECTION_LABELS } from '@capi/shared/recurring'
import type { RecurringSection } from '@capi/shared/recurring'

/** Each section's colour, the same in the editor and on the page. */
export const SECTION_COLORS: Record<RecurringSection, string> = {
  subscription: 'var(--chart-7)',
  fixed: 'var(--chart-1)',
  variable: 'var(--chart-4)',
}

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
      {RECURRING_SECTIONS.map((section) => (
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
