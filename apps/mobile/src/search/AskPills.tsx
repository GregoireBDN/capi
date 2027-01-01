import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { saidBy } from '@capi/shared/conversation'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { CapiAsking } from './use-conversation'

/** One thing to ask in a tap, under a name of its own or as it is said. */
export function AskPill({
  name,
  asking,
  onAsk,
}: {
  name?: string
  asking: CapiAsking
  onAsk: (asking: CapiAsking) => void
}) {
  return <Pill label={name ?? saidBy(asking)} onPress={() => onAsk(asking)} />
}

/** One of them: a tap does it. */
export function Pill({
  icon: Icon,
  label,
  onPress,
}: {
  icon?: LucideIcon
  label: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      onPress={() => {
        haptic.choice()
        onPress()
      }}
      style={{
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 16,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        // The primary at 12 %, on the panel as on a bubble.
        backgroundColor: `${theme.primary}1f`,
      }}
    >
      {Icon && <Icon size={19} color={theme.primary} />}
      <T
        size={16}
        weight={600}
        color={theme.primary}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {label}
      </T>
    </Press>
  )
}

/** A few of them over the field, on one line that slides. */
export function PillLine({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -16, flexGrow: 0 }}
      contentContainerStyle={{
        paddingHorizontal: 16,
        gap: 8,
        alignItems: 'center',
      }}
    >
      {children}
    </ScrollView>
  )
}

/** Inside a bubble, one under the other when they do not fit. */
export function PillWrap({ children }: { children: ReactNode }) {
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}
    >
      {children}
    </View>
  )
}
