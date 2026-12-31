import {
  ArrowDownLeft,
  ArrowUpRight,
  RotateCw,
  Undo2,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { EntryKind } from '@capi/shared/manual-entry'
import { REFUND_LABEL } from '@capi/shared/refunds'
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
const REFUND = { label: REFUND_LABEL, icon: Undo2 }

const SIZE = 44

/** The chosen kind is a blue pill with its word, the two others round icons. */
export function KindSwitch({
  kind,
  refund,
  onChange,
}: {
  kind: EntryKind
  /**
   * Money in filed in an expense category (#1834): « Remboursement », in the
   * place of money coming in.
   */
  refund: boolean
  onChange: (kind: EntryKind) => void
}) {
  const theme = useTheme()
  const shown = refund ? 'income' : kind
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Type d’opération"
      style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}
    >
      {KINDS.map(({ kind: own, ...look }) => {
        const chosen = own === shown
        const { label, icon: Icon } = chosen && refund ? REFUND : look
        return (
          <Press
            key={own}
            sink={0.92}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: chosen }}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(own)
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
