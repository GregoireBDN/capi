import { deep, IconDisc, OptionRow } from '@capi/ui'
import { RECURRING_SECTIONS, SECTION_LABELS } from '@capi/shared/recurring'
import type { RecurringSection } from '@capi/shared/recurring'
import { markSection, SECTION_TONES } from '@capi/shared/tones'
import type { SectionTone } from '@capi/shared/tones'
import { TONE_COLORS } from '#/components/shared'

const COLORS: Record<SectionTone, string> = {
  chart5: TONE_COLORS.chart5,
  primary: 'var(--primary)',
  primaryDeep: deep('var(--primary)'),
  chart6: TONE_COLORS.chart6,
}

/** The colour of a section's marks, the same in the editor and on the page. */
export const SECTION_COLORS: Record<keyof typeof SECTION_TONES, string> = {
  subscription: COLORS[SECTION_TONES.subscription],
  fixed: COLORS[SECTION_TONES.fixed],
  variable: COLORS[SECTION_TONES.variable],
  incomes: COLORS[SECTION_TONES.incomes],
}

/** An item's mark: its section's colour, wherever it is listed. */
export const markColor = (item: Parameters<typeof markSection>[0]) =>
  SECTION_COLORS[markSection(item)]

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
