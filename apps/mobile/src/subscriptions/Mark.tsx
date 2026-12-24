import { View } from 'react-native'
import { Circle, Svg } from 'react-native-svg'
import { prepaidProgress } from '@capi/shared/recurring-page'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'

interface Marked {
  name: string
  icon: string | null
  termMonths: number | null
  renewalDate: string | null
  lastSeenDate: string
}

const ICON = 'icon:'

/**
 * An item's disc (#1217): the icon the owner chose, else its initial, in
 * its section's colour. A brand's logo is drawn by the web app only for now.
 */
export function Mark({
  item,
  color,
  size = 40,
  faded = false,
}: {
  item: Pick<Marked, 'name' | 'icon'>
  color: string
  size?: number
  /** Put away: grey. */
  faded?: boolean
}) {
  const theme = useTheme()
  const chosen = item.icon?.startsWith(ICON)
    ? categoryIcon(item.icon.slice(ICON.length))
    : undefined
  return (
    <Disc
      icon={chosen}
      monogram={item.name}
      color={faded ? theme.muted : color}
      solid={!faded}
      size={size}
    />
  )
}

const SIZE = 44
const STROKE = 3
const RADIUS = (SIZE - STROKE) / 2
const TURN = 2 * Math.PI * RADIUS

/**
 * A row's mark; for a plan paid upfront, a smaller one in a ring that fills
 * up until its renewal (#545).
 */
export function RowMark({
  item,
  color,
  today,
  faded,
}: {
  item: Marked
  color: string
  today: string
  faded?: boolean
}) {
  const theme = useTheme()
  const progress = prepaidProgress(item, today)
  if (progress === null || faded)
    return <Mark item={item} color={color} faded={faded} />
  return (
    <View
      style={{
        width: SIZE,
        height: SIZE,
        marginHorizontal: -2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={SIZE}
        height={SIZE}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          stroke={theme.track}
        />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          stroke={color}
          strokeDasharray={`${TURN * progress} ${TURN}`}
        />
      </Svg>
      <Mark item={item} color={color} size={30} />
    </View>
  )
}
