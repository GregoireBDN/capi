import { Check, Trash2 } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '#/lib/theme'
import { Button } from './Button'
import { KeyPair, usePairFits } from './KeyPair'
import { useKeyboardLift } from './use-keyboard-lift'

const GAP = 8
const FOOT = 14
/** Far enough under the keys to reach the panel's edge, keyboard open. */
const UNDER = 400
/** A key's height. */
const KEY_ROW = 52

/** How far above the panel's edge the dock rests. */
const useRest = () => Math.max(useSafeAreaInsets().bottom, FOOT)

/** The room one row of docked keys takes, and its air. */
export const useDockRoom = () => useRest() + KEY_ROW + FOOT

/** Keys at the foot of a panel, riding on the keyboard when it opens. */
export function KeyboardDock({
  sunk = 0,
  solid = false,
  children,
}: {
  /** Points at its foot that may stay under the keyboard. */
  sunk?: number
  /** The panel's colour behind a white key, over a white list. */
  solid?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const lift = useKeyboardLift()
  const rest = useRest()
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
      {solid && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -12,
            bottom: -UNDER,
            left: -18,
            right: -18,
            backgroundColor: theme.panel,
          }}
        />
      )}
      {children}
    </Animated.View>
  )
}

/** The height of « Supprimer » and its gap, left under the keyboard. */
const DELETE = 62

/** The white key beside « Supprimer »: « Archiver », « Réactiver ». */
export interface DockSecondKey {
  icon: LucideIcon
  label: string
  busy?: boolean
  onPress: () => void
}

/** « Enregistrer », and « Supprimer » under it, `beside` it « Archiver ». */
export function SaveDock({
  icon = Check,
  label = 'Enregistrer',
  onSave,
  onDelete,
  deleteLabel = 'Supprimer',
  deleteIcon = Trash2,
  beside,
  busy = false,
  disabled = false,
  above,
}: {
  icon?: LucideIcon
  label?: string
  /** Without it « Supprimer » is alone, until there is something to save. */
  onSave?: () => void
  onDelete?: () => void
  /** « Retirer » for what is taken off, not destroyed. */
  deleteLabel?: string
  deleteIcon?: LucideIcon
  beside?: DockSecondKey
  busy?: boolean
  disabled?: boolean
  /** Over the keys: why a save failed. */
  above?: ReactNode
}) {
  const fits = usePairFits()
  const lines = beside && !fits ? 2 : 1
  const deleteKey = onDelete && (
    <Button
      kind="danger"
      icon={deleteIcon}
      label={deleteLabel}
      onPress={onDelete}
      disabled={busy || beside?.busy}
    />
  )
  return (
    <KeyboardDock sunk={onDelete ? DELETE * lines : 0}>
      {above}
      {onSave && (
        <Button
          icon={icon}
          label={label}
          onPress={onSave}
          busy={busy}
          disabled={disabled}
        />
      )}
      {beside ? (
        <KeyPair>
          <Button kind="quiet" disabled={busy} {...beside} />
          {deleteKey}
        </KeyPair>
      ) : (
        deleteKey
      )}
    </KeyboardDock>
  )
}
