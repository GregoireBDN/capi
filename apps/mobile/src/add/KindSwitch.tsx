import { ArrowDownLeft, ArrowUpRight, RotateCw } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { EntryKind } from '@capi/shared/manual-entry'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** Money going out, coming in, or staying in the owner's accounts (#1242). */
const KINDS: readonly { kind: EntryKind; label: string; icon: LucideIcon }[] = [
  { kind: 'expense', label: 'Dépense', icon: ArrowUpRight },
  { kind: 'income', label: 'Revenu', icon: ArrowDownLeft },
  { kind: 'transfer', label: 'Virement', icon: RotateCw },
]

const SIZE = 44

/** The chosen kind is a blue pill with its word, the two others round icons. */
export function KindSwitch({
  kind,
  own = false,
  onChange,
}: {
  kind: EntryKind
  /** Only what is the owner's own: no transfer, which needs the network. */
  own?: boolean
  onChange: (kind: EntryKind) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Type d’opération"
      style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}
    >
      {KINDS.filter((each) => !own || each.kind !== 'transfer').map((each) => {
        const { label, icon: Icon } = each
        const chosen = each.kind === kind
        return (
          <Press
            key={each.kind}
            sink={0.92}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: chosen }}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(each.kind)
            }}
            style={{
              height: SIZE,
              minWidth: SIZE,
              borderRadius: SIZE / 2,
              paddingLeft: chosen ? 13 : 0,
              paddingRight: chosen ? 17 : 0,
              gap: 6,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: chosen ? theme.primary : theme.control,
            }}
          >
            <Icon
              size={19}
              strokeWidth={2.2}
              color={chosen ? theme.onPrimary : theme.muted}
            />
            {chosen && (
              <T size={16} weight={600} color={theme.onPrimary}>
                {label}
              </T>
            )}
          </Press>
        )
      })}
    </View>
  )
}
