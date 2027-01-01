import type { LucideIcon } from 'lucide-react-native'
import { Plus } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { usePinned } from './head-slot'

/** A page's main action: its round key at the end of the title's line. */
export interface PageMain {
  /** In full, for VoiceOver: « Ajouter un abonnement ». */
  label: string
  /** A « + » unless it updates the page's figure. */
  icon?: LucideIcon
  busy?: boolean
  onPress: () => void
}

const SIZE = 42

/**
 * The page's round blue key (the owner, 2027-01-01, #1541): what it adds, or
 * on an account what updates its figure (a statement, a value), by its icon
 * alone. One a page, drawn in the header wherever the page puts it; what
 * adds to a section is an `AddPill` on its title.
 */
export function HeadMain(main: PageMain) {
  const key = <RoundMain {...main} />
  return usePinned('main', key) ? null : key
}

function RoundMain({ label, icon: Icon = Plus, busy, onPress }: PageMain) {
  const theme = useTheme()
  return (
    <Press
      sink={0.9}
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      hitSlop={4}
      onPress={onPress}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={theme.onPrimary} />
      ) : (
        <Icon size={23} color={theme.onPrimary} strokeWidth={2.4} />
      )}
    </Press>
  )
}
