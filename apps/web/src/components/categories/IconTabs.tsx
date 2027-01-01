import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { ICON_TABS } from '@capi/shared/flags'
import type { IconTab } from '@capi/shared/flags'

/** « Icônes » or « Drapeaux »: the two lists an envelope's badge takes from. */
export function IconTabs({
  value,
  onChange,
}: {
  value: IconTab
  onChange: (tab: IconTab) => void
}) {
  return (
    <SegmentedControl
      fullWidth
      aria-label="Icône ou drapeau"
      value={value}
      onValueChange={onChange}
    >
      {ICON_TABS.map((tab) => (
        <SegmentedControlItem key={tab.value} value={tab.value}>
          {tab.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
