import { View } from 'react-native'
import { Circle, Path, Svg } from 'react-native-svg'
import { prepaidProgress } from '@capi/shared/recurring-page'
import { markOf } from '@capi/shared/subscription-mark'
import type { MarkChoice } from '@capi/shared/subscription-mark'
import { useCovering } from '#/lib/covering'
import { categoryIcon, isCategoryIcon } from '#/lib/icons'
import { ink, mix, pale, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { BRAND_PATHS } from './brand-paths.gen'

interface Marked {
  name: string
  icon: string | null
  termMonths: number | null
  renewalDate: string | null
  lastSeenDate: string
}

/**
 * An item's disc (#1217): the owner's choice (a brand's logo, an icon, its
 * initial), else the logo found from its name, else its initial, white on
 * its section's colour. The logos are bundled (`brand-paths.gen.ts`), never
 * fetched.
 */
export function Mark({
  item,
  color,
  size = 40,
  faded = false,
  choice,
  onFill = false,
}: {
  item: Pick<Marked, 'name' | 'icon'>
  color: string
  size?: number
  /** Put away: grey. */
  faded?: boolean
  /** A choice to show instead of the stored one (« Icône »). */
  choice?: MarkChoice
  /** On a card of that colour: the colours swapped, a white disc. */
  onFill?: boolean
}) {
  const theme = useTheme()
  const covering = useCovering() !== null
  const mark = choice ?? markOf(item.name, item.icon, isCategoryIcon)
  const tone = faded ? theme.muted : color
  const white = onFill && !faded
  if (mark.kind !== 'brand')
    return (
      <Disc
        icon={mark.kind === 'icon' ? categoryIcon(mark.name) : undefined}
        monogram={item.name}
        color={tone}
        solid={!faded && !onFill}
        base={white ? '#ffffff' : undefined}
        size={size}
        style={white ? { backgroundColor: '#ffffff' } : undefined}
      />
    )
  let fill = tone
  let glyph = '#ffffff'
  if (faded) {
    fill = pale(tone, theme.card, theme)
    glyph = ink(tone, theme)
  } else if (onFill) {
    fill = '#ffffff'
    glyph = mix(color, '#000000', 0.8)
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: fill,
      }}
    >
      <Svg width={size * 0.52} height={size * 0.52} viewBox="0 0 24 24">
        <Path
          d={BRAND_PATHS[mark.brand.slug]}
          fill={glyph}
          opacity={covering ? 0 : 1}
        />
      </Svg>
    </View>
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
