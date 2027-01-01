import {
  ARCH_ICON_ROOM,
  ARCH_MAX,
  ARCH_RING,
  ARCH_SHAPE,
  ARCH_VIEW,
  archArcs,
  archFigureSize,
  archPoint,
} from '@capi/shared/arch-gauge'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Circle, Defs, LinearGradient, Stop, Svg } from 'react-native-svg'
import { useHeadFigure } from '#/lib/head-figure'
import { mix } from '#/lib/theme'
import { T, TIGHT_TEXT } from './T'

export interface ArchPart {
  key: string
  /** Its weight; at or under zero it has no arc. */
  value: number
  /** `#rrggbb`. */
  color: string
  /** Drawn on its arc when the arc has room for it. */
  icon?: LucideIcon
  /** The icon's colour on that arc. */
  ink?: string
  /** Drawn in its colour as given, without the lighter start and deeper end. */
  flat?: boolean
}

/** The page's own margins, each side, before the gauge is measured. */
const PAGE_MARGIN = 20
/** Room kept on each side of the arch, as on the web's phone page. */
const INSET = 17
/** How far under its digits a line of the figure's face ends, per size. */
const UNDER_DIGITS = 0.14
const ICON = 17
/**
 * The halo under the arch (the web's « Néon », #1546), in the view's units:
 * the arch again in the biggest part's colour, a little lower, as rings
 * wider and wider and nearly clear, so it fades like a blur. Drawn, not
 * filtered: an SVG filter is not the same on every phone.
 */
const HALO = { down: 1.25, rings: 16, step: 0.5, opacity: 0.012 }
/** Room around the arch for the halo, in the view's units. */
const ROOM = { side: 6, top: 5, bottom: 9 }

/**
 * A section's answer under the arch of its gauge (« Jauge »): a half ring
 * from left to right over the top, an arc per part as long as its share,
 * a soft halo under it, the figure in the narrow face, then one short
 * line. The web's gauge, figure for figure (`@capi/shared/arch-gauge`).
 */
export function ArchFigure({
  parts,
  label,
  name,
  value,
  above,
  children,
  halo = true,
}: {
  parts: readonly ArchPart[]
  /** What VoiceOver says of the whole. */
  label: string
  /** What the page's header calls the figure, on a page of several. */
  name?: string
  /** The figure, already written in whole euros. */
  value: string
  /** One short line just over the figure, inside the arch. */
  above?: ReactNode
  /** One short line under the arch. */
  children?: ReactNode
  /** The soft light under the arch; off when its biggest part is grey. */
  halo?: boolean
}) {
  const window = useWindowDimensions()
  const passed = useHeadFigure({ value, name })
  // As wide as the page lets it be, the web's width at most.
  const [room, setRoom] = useState(window.width - 2 * PAGE_MARGIN)
  const width = Math.min(ARCH_MAX.width, room - 2 * INSET)
  const height = width / 2
  /** Points per unit of the view. */
  const unit = width / ARCH_VIEW.width
  const arcs = archArcs(
    parts.map((part) => part.value),
    ARCH_SHAPE,
  ).map((arc) => ({ ...arc, part: parts[arc.index] }))
  // The biggest part lends its colour to the halo.
  const lead = parts.reduce<ArchPart | null>(
    (big, part) => (big && big.value >= part.value ? big : part),
    null,
  )
  const size = archFigureSize(value, width)
  const ring = {
    cx: ARCH_VIEW.centre,
    cy: ARCH_VIEW.centre,
    r: ARCH_RING.radius,
    fill: 'none',
  }
  return (
    <View
      accessible
      accessibilityLabel={label}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      style={{ gap: 8 }}
    >
      <View style={{ width, height, alignSelf: 'center' }}>
        <Svg
          pointerEvents="none"
          width={(ARCH_VIEW.width + 2 * ROOM.side) * unit}
          height={(ARCH_VIEW.height + ROOM.top + ROOM.bottom) * unit}
          viewBox={`${-ROOM.side} ${-ROOM.top} ${ARCH_VIEW.width + 2 * ROOM.side} ${ARCH_VIEW.height + ROOM.top + ROOM.bottom}`}
          style={{
            position: 'absolute',
            left: -ROOM.side * unit,
            top: -ROOM.top * unit,
          }}
        >
          <Defs>
            {/* Each arc lighter at its start, deeper at its end. */}
            {arcs.map(({ part }) =>
              part.flat ? null : (
                <LinearGradient
                  key={part.key}
                  id={`arch-${part.key}`}
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <Stop
                    offset="0"
                    stopColor={mix(part.color, '#ffffff', 0.65)}
                  />
                  <Stop
                    offset="1"
                    stopColor={mix(part.color, '#000000', 0.85)}
                  />
                </LinearGradient>
              ),
            )}
          </Defs>
          {halo &&
            lead &&
            arcs.length > 0 &&
            Array.from({ length: HALO.rings }, (_, wider) => (
              <Circle
                key={wider}
                cx={ARCH_VIEW.centre}
                cy={ARCH_VIEW.centre + HALO.down}
                r={ARCH_RING.radius}
                fill="none"
                stroke={lead.color}
                strokeOpacity={HALO.opacity}
                strokeWidth={ARCH_RING.width + wider * HALO.step}
                strokeLinecap="round"
                strokeDasharray={`${ARCH_SHAPE.half} ${ARCH_SHAPE.half}`}
                strokeDashoffset={-ARCH_SHAPE.half}
              />
            ))}
          {arcs.map(({ part, start, length }) => (
            <Circle
              key={part.key}
              {...ring}
              strokeWidth={ARCH_RING.width}
              stroke={part.flat ? part.color : `url(#arch-${part.key})`}
              strokeDasharray={`${length} ${2 * ARCH_SHAPE.half - length}`}
              // A circle starts at three o'clock: half a turn back, then on.
              strokeDashoffset={-(ARCH_SHAPE.half + start)}
            />
          ))}
        </Svg>
        {arcs.map(({ part, middle, length }) => {
          if (!part.icon || length < ARCH_ICON_ROOM) return null
          const Icon = part.icon
          const point = archPoint(middle, ARCH_SHAPE.half)
          return (
            <View
              key={part.key}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left:
                  (ARCH_VIEW.centre + ARCH_RING.radius * point.x) * unit -
                  ICON / 2,
                top:
                  (ARCH_VIEW.centre + ARCH_RING.radius * point.y) * unit -
                  ICON / 2,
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
          ref={passed}
          collapsable={false}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: -size * UNDER_DIGITS,
            alignItems: 'center',
          }}
        >
          {above}
          <T
            size={size}
            maxFontSizeMultiplier={TIGHT_TEXT}
            numberOfLines={1}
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
