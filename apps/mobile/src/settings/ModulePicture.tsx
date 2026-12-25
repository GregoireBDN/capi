import { MODULE_PICTURES, PICTURE_BOX } from '@capi/shared/module-pictures'
import type { Paint, Shape } from '@capi/shared/module-pictures'
import type { ModuleId } from '@capi/shared/modules'
import { View } from 'react-native'
import { Circle, Ellipse, Path, Rect, Svg } from 'react-native-svg'
import { moduleTone } from '#/lib/module-tones'
import { mix, useTheme } from '#/lib/theme'

/** One shape of a picture, in its colour `c` and pale tint `p`. */
function Drawn({ shape, c, p }: { shape: Shape; c: string; p: string }) {
  const { kind, fill, stroke, round, dash, ...rest } = shape
  const paints: Record<Paint, string> = { c, p, white: '#ffffff' }
  const look = {
    ...rest,
    fill: fill ? paints[fill] : 'none',
    stroke: stroke && paints[stroke],
    strokeDasharray: dash,
    ...(round &&
      ({ strokeLinecap: 'round', strokeLinejoin: 'round' } as const)),
  }
  if (kind === 'path') return <Path {...look} />
  if (kind === 'circle') return <Circle {...look} />
  if (kind === 'ellipse') return <Ellipse {...look} />
  return <Rect {...look} />
}

/**
 * A module's small picture (#981, the owner's « B · Vignette »), the web
 * app's own shapes: drawn in its section's colour on its pale tint, in grey
 * when the module is off. Decorative: the name says it.
 */
export function ModulePicture({
  id,
  width = 52,
  off = false,
  plate,
}: {
  id: ModuleId
  width?: number
  /** Switched off: grey instead of its colour. */
  off?: boolean
  /** Its background instead of the pale tint (a tile already tinted). */
  plate?: string
}) {
  const theme = useTheme()
  const colour = off ? theme.muted : theme[moduleTone(id)]
  const height = (width * PICTURE_BOX.height) / PICTURE_BOX.width
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: plate ?? mix(colour, theme.card, 0.14),
      }}
    >
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${PICTURE_BOX.width} ${PICTURE_BOX.height}`}
      >
        {MODULE_PICTURES[id].map((shape, index) => (
          <Drawn
            key={index}
            shape={shape}
            c={colour}
            p={mix(colour, theme.card, 0.3)}
          />
        ))}
      </Svg>
    </View>
  )
}
