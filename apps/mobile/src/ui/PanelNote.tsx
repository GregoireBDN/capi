import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/** Why a panel refused, over its keys. */
export function PanelNote({ children }: { children?: string | null }) {
  const theme = useTheme()
  if (!children) return null
  return (
    <T
      size={16.5}
      color={theme.destructive}
      accessibilityLiveRegion="polite"
      style={{ textAlign: 'center' }}
    >
      {children}
    </T>
  )
}
