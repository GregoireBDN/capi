import type { PressableProps } from 'react-native'
import { displayLabel } from '@capi/shared/transaction-labels'
import type { TransactionDto } from '#/api/types.gen'
import { mix } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { swipeLabel } from './SwipeRow'
import type { Swipe } from './SwipeRow'

/** What a row is told while rows are ticked (#1510). */
export interface RowTicking {
  /** Rows are being ticked: a tap ticks this one, nothing else. */
  selecting?: boolean
  selected?: boolean
  /** A long press starts ticking with this row; without it, none does. */
  onSelectStart?: (item: TransactionDto) => void
  onTick?: (item: TransactionDto, on: boolean) => void
}

/** A ticked row is pale blue, over its own white or grey. */
const TICKED = 0.1
const TICKED_DARK = 0.18

/**
 * What a row sits on. A row the bank did not send is the page's grey, not
 * white like a statement's (the web's); ticked, pale blue over either.
 */
export function rowGround(
  item: TransactionDto,
  ticked: boolean,
  theme: Theme,
): string {
  const ground = item.manual ? theme.background : theme.card
  return ticked
    ? mix(theme.primary, ground, theme.dark ? TICKED_DARK : TICKED)
    : ground
}

type KeyProps = Pick<
  PressableProps,
  | 'accessibilityRole'
  | 'accessibilityState'
  | 'accessibilityLabel'
  | 'accessibilityHint'
  | 'accessibilityActions'
  | 'onAccessibilityAction'
  | 'onPress'
  | 'onLongPress'
>

/** A row being ticked is a check box: a tap ticks or unticks it. */
function tickKey(item: TransactionDto, ticking: RowTicking): KeyProps {
  const press = () => ticking.onTick?.(item, !ticking.selected)
  return {
    accessibilityRole: 'checkbox',
    accessibilityState: { checked: ticking.selected === true },
    accessibilityLabel: `Sélectionner ${displayLabel(item)}`,
    onAccessibilityAction: press,
    onPress: press,
  }
}

/**
 * What the row does under the finger: it opens, and a long press starts a
 * selection with it; while rows are ticked, a tap ticks it. VoiceOver gets
 * the swipe and the long press as the row's actions.
 */
export function rowKey(
  item: TransactionDto,
  ticking: RowTicking,
  {
    swipe,
    onSwipe,
    onOpen,
  }: { swipe: Swipe; onSwipe: () => void; onOpen: () => void },
): KeyProps {
  if (ticking.selecting && ticking.onTick) return tickKey(item, ticking)
  const start = ticking.onSelectStart
  return {
    accessibilityHint: 'Ouvre l’opération',
    accessibilityActions: [
      { name: 'activate' },
      { name: swipe, label: swipeLabel(swipe) },
      ...(start ? [{ name: 'select', label: 'Sélectionner' }] : []),
    ],
    onAccessibilityAction: ({ nativeEvent: { actionName } }) => {
      if (actionName === 'select') start?.(item)
      else if (actionName === swipe) onSwipe()
      else onOpen()
    },
    onPress: onOpen,
    onLongPress: start && (() => start(item)),
  }
}
