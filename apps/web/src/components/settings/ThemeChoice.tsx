import { THEME_WORDS } from '@capi/shared/settings-list'
import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { irisFrom } from '#/lib/iris'
import type { ThemeMode } from '#/lib/use-theme'
import { useThemePreference } from '#/lib/use-theme-preference'

const THEMES: readonly { value: ThemeMode; label: string }[] = [
  { value: 'light', label: THEME_WORDS.light },
  { value: 'dark', label: THEME_WORDS.dark },
  { value: 'auto', label: THEME_WORDS.auto },
]

/**
 * The theme as three segments filling their row (#300, the shared
 * `SegmentedControl` of #289): applied at once, its colours
 * opening from the segment touched, and saved on the account.
 */
export function ThemeChoice({ labelledBy }: { labelledBy: string }) {
  const { mode, setPreference } = useThemePreference()

  return (
    <SegmentedControl
      fullWidth
      aria-labelledby={labelledBy}
      onPointerDownCapture={irisFrom}
      value={mode}
      onValueChange={(value) => void setPreference(value)}
    >
      {THEMES.map(({ value, label }) => (
        <SegmentedControlItem key={value} value={value}>
          {label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
