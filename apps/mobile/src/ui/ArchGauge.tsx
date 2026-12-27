import { archArcs, archPoint } from '@capi/shared/arch-gauge'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Circle, Svg } from 'react-native-svg'
import { T, TIGHT_TEXT } from './T'

export interface ArchPart {
  key: string
  /** Its weight; at or under zero it has no arc. */
  value: number
  color: string
  /** Drawn on its arc when the arc has room for it. */
  icon?: LucideIcon
  /** The icon's colour on that arc. */
  ink?: string
}

const WIDTH = 256
const STROKE = 26
const RADIUS = (WIDTH - STROKE) / 2
/** The arch ends on the bottom edge: the figure stands on that line. */
const HEIGHT = WIDTH / 2
/** How far under its digits a line of the figure's face ends, per size. */
const UNDER_DIGITS = 0.14
/** The gauge is the top half of the ring. */
const SHAPE = { half: Math.PI * RADIUS, gap: 7, min: 6 }
/** The shortest arc that carries its icon. */
const ICON_ROOM = 30
const ICON = 17
/** « 9 999 € »: a longer figure is written smaller, to stay under the arch. */
const LONG_FIGURE = 7

/**
 * A section's answer under the arch of its gauge (« Jauge »): a half ring
 * from left to right over the top, an arc per part as long as its share,
 * the figure in the narrow face under it, then one short line.
 */
export function ArchFigure({
  parts,
  label,
  value,
  above,
  children,
}: {
  parts: readonly ArchPart[]
  /** What VoiceOver says of the whole. */
  label: string
  /** The figure, already written in whole euros. */
  value: string
  /** One short line just over the figure, inside the arch. */
  above?: ReactNode
  /** One short line under the arch. */
  children?: ReactNode
}) {
  const arcs = archArcs(
    parts.map((part) => part.value),
    SHAPE,
  ).map((arc) => ({ ...arc, part: parts[arc.index] }))
  const long = value.length > LONG_FIGURE
  const size = long ? 38 : 46
  return (
    <View accessible accessibilityLabel={label} style={{ gap: 8 }}>
      <View style={{ width: WIDTH, height: HEIGHT, alignSelf: 'center' }}>
        <Svg width={WIDTH} height={HEIGHT}>
          {arcs.map(({ part, start, length }) => (
            <Circle
              key={part.key}
              cx={WIDTH / 2}
              cy={WIDTH / 2}
              r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              stroke={part.color}
              strokeDasharray={`${length} ${2 * SHAPE.half - length}`}
              // A circle starts at three o'clock: half a turn back, then on.
              strokeDashoffset={-(SHAPE.half + start)}
            />
          ))}
        </Svg>
        {arcs.map(({ part, middle, length }) => {
          if (!part.icon || length < ICON_ROOM) return null
          const Icon = part.icon
          const point = archPoint(middle, SHAPE.half)
          return (
            <View
              key={part.key}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: WIDTH / 2 + RADIUS * point.x - ICON / 2,
                top: WIDTH / 2 + RADIUS * point.y - ICON / 2,
              }}
            >
              <Icon
                size={ICON}
                color={part.ink ?? '#ffffff'}
                strokeWidth={2.25}
              />
            </View>
          )
        })}
        {/* The figure stands on the line the arch ends on, at the same
            place whatever follows (the owner, 2026-12-27). */}
        <View
          style={{
            position: 'absolute',
            left: STROKE + 8,
            right: STROKE + 8,
            bottom: -size * UNDER_DIGITS,
            alignItems: 'center',
          }}
        >
          {above}
          <T
            size={size}
            maxFontSizeMultiplier={TIGHT_TEXT}
            numberOfLines={1}
            adjustsFontSizeToFit
            weight="figure"
            style={{ lineHeight: size }}
          >
            {value}
          </T>
        </View>
      </View>
      {/* Under the arch, never beside the figure. */}
      {children && <View style={{ alignItems: 'center' }}>{children}</View>}
    </View>
  )
}
