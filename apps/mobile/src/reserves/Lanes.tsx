import { View } from 'react-native'
import { movableReserves } from '@capi/shared/reserves'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { moved, SortList } from '#/ui/SortList'
import { toastFailed } from '#/ui/Toast'
import { Lane, LANE_HEIGHT } from './Lane'
import { moveReserves } from './queries'

const RADIUS = 30
const GAP = 10

/**
 * The reserves in the plan's order, a card each, with no grip (the owner,
 * 2027-01-01). While `arranging` (the key by the list's title, or a finger
 * held on a card) the cards tremble and one held moves (#1274): the order
 * shows at once and is saved as the card lands. The reserves without a
 * target stay last and still (they are never full); nor is there one to
 * move alone.
 */
export function Lanes({
  plan,
  arranging,
  onArrange,
  onOpen,
  onDragging,
}: {
  plan: ReservesDto
  arranging: boolean
  /** A finger held on a card that moves. */
  onArrange: () => void
  onOpen: (reserve: ReserveDto) => void
  onDragging: (dragging: boolean) => void
}) {
  const theme = useTheme()
  const movable = movableReserves(plan.reserves)
  const fixed = plan.reserves.filter((reserve) => !movable.includes(reserve))
  const lane = (reserve: ReserveDto, moves: boolean) => (
    <Lane
      reserve={reserve}
      currentMonth={plan.currentMonth}
      onPress={() => onOpen(reserve)}
      onHold={moves ? onArrange : undefined}
    />
  )
  return (
    <View style={{ gap: GAP }}>
      {movable.length > 0 && (
        <SortList
          items={movable}
          keyOf={(reserve) => reserve.envelopeId}
          nameOf={(reserve) => reserve.name}
          height={LANE_HEIGHT}
          gap={GAP}
          radius={RADIUS}
          grip="none"
          arranging={arranging}
          onDragging={onDragging}
          onMove={(from, to) => {
            const next = moved(movable, from, to)
            moveReserves({ ...plan, reserves: [...next, ...fixed] }).catch(
              (failure: unknown) => {
                haptic.refused()
                toastFailed(saveFailure(failure))
              },
            )
          }}
        >
          {(reserve) => lane(reserve, true)}
        </SortList>
      )}
      {fixed.map((reserve) => (
        <View
          key={reserve.envelopeId}
          style={{
            height: LANE_HEIGHT,
            borderRadius: RADIUS,
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
          }}
        >
          {lane(reserve, false)}
        </View>
      ))}
    </View>
  )
}
