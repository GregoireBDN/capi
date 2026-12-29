import { Check, Trash2 } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from './Button'
import { useKeyboardLift } from './use-keyboard-lift'

const GAP = 8
const FOOT = 14

/** Keys at the foot of a panel, riding on the keyboard when it opens. */
export function KeyboardDock({
  sunk = 0,
  children,
}: {
  /** Points at its foot that may stay under the keyboard. */
  sunk?: number
  children: ReactNode
}) {
  const { bottom } = useSafeAreaInsets()
  const lift = useKeyboardLift()
  const rest = Math.max(bottom, FOOT)
  const ride = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(lift.value + GAP - rest - sunk, 0) }],
  }))
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        { position: 'absolute', left: 18, right: 18, bottom: rest, gap: GAP },
        ride,
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** The height of « Supprimer » and its gap, left under the keyboard. */
const DELETE = 62

/** « Enregistrer », and « Supprimer » under it. */
export function SaveDock({
  icon = Check,
  label = 'Enregistrer',
  onSave,
  onDelete,
  deleteLabel = 'Supprimer',
  busy = false,
  disabled = false,
  above,
}: {
  icon?: LucideIcon
  label?: string
  onSave: () => void
  onDelete?: () => void
  /** « Retirer » for what is taken off, not destroyed. */
  deleteLabel?: string
  busy?: boolean
  disabled?: boolean
  /** Over the keys: why a save failed. */
  above?: ReactNode
}) {
  return (
    <KeyboardDock sunk={onDelete ? DELETE : 0}>
      {above}
      <Button
        icon={icon}
        label={label}
        onPress={onSave}
        busy={busy}
        disabled={disabled}
      />
      {onDelete && (
        <Button
          kind="danger"
          icon={Trash2}
          label={deleteLabel}
          onPress={onDelete}
          disabled={busy}
        />
      )}
    </KeyboardDock>
  )
}
