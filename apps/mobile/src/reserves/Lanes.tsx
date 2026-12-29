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
 * The reserves in the plan's order, a card each. A card held by its grip
 * moves (#1274): the order shows at once and is saved as the card lands.
 * The reserves without a target stay last, without a grip (they are never
 * full); nor is there one to move alone.
 */
export function Lanes({
  plan,
  onOpen,
  onDragging,
}: {
  plan: ReservesDto
  onOpen: (reserve: ReserveDto) => void
  onDragging: (dragging: boolean) => void
}) {
  const theme = useTheme()
  const movable = movableReserves(plan.reserves)
  const fixed = plan.reserves.filter((reserve) => !movable.includes(reserve))
  const lane = (reserve: ReserveDto, handled: boolean) => (
    <Lane
      reserve={reserve}
      currentMonth={plan.currentMonth}
      handled={handled}
      onPress={() => onOpen(reserve)}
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
          grip="corner"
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
