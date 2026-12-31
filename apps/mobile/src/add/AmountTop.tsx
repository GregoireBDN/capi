import { View } from 'react-native'
import type { EntryKind } from '@capi/shared/manual-entry'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { KindSwitch } from './KindSwitch'

/**
 * Over the amount: the kind of entry, or who paid it; and a word when the
 * draft is one the phone kept.
 */
export function AmountTop({
  kind,
  refund,
  payer,
  resumed,
  onKind,
  onRestart,
}: {
  /** Null when the panel was opened on a category: its kind is known. */
  kind: EntryKind | null
  /** Money in filed in an expense category. */
  refund: boolean
  payer: string | null
  resumed: boolean
  onKind: (kind: EntryKind) => void
  onRestart: () => void
}) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'center', gap: 4, minHeight: 44 }}>
      {payer ? (
        <View
          style={{
            minHeight: 44,
            borderRadius: 22,
            paddingHorizontal: 18,
            justifyContent: 'center',
            backgroundColor: pale(theme.primary, theme.panel, theme),
          }}
        >
          <T size={17} weight={600} color={theme.primary} numberOfLines={1}>
            {payer} a payé
          </T>
        </View>
      ) : (
        kind && <KindSwitch kind={kind} refund={refund} onChange={onKind} />
      )}
      {resumed && (
        <Press
          sink={0.96}
          accessibilityLabel="Brouillon repris, effacer"
          onPress={() => {
            haptic.key()
            onRestart()
          }}
          style={{
            minHeight: 44,
            flexDirection: 'row',
            gap: 6,
            alignItems: 'center',
          }}
        >
          <T size={15.5} color={theme.panelMuted}>
            Brouillon repris ·
          </T>
          <T size={15.5} weight={600} color={theme.primary}>
            Effacer
          </T>
        </Press>
      )}
    </View>
  )
}
