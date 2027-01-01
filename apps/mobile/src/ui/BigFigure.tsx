import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Circle, Svg } from 'react-native-svg'
import { useHeadFigure } from '#/lib/head-figure'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

const SIZES = { page: 56, card: 50 }

/**
 * The one big figure of a screen, in the narrow face and whole euros: a few
 * words over it, how far the month goes under it, then what explains it.
 * The page's header shows it once it has slid under it (`useHeadFigure`).
 */
export function BigFigure({
  label,
  labelEnd,
  name,
  value,
  tone = 'plain',
  size = 'page',
  pill,
  beside,
  aside,
  onOpen,
  children,
}: {
  label?: string
  /** Level with the label, at the line's end: a small pill. */
  labelEnd?: ReactNode
  /** What the header calls it: its section's name, on a page of several. */
  name?: string
  /** Already written: `formatWholeEuros(cents)`. */
  value: string
  tone?: 'plain' | 'good' | 'bad'
  size?: keyof typeof SIZES
  /** A `FigurePill`. */
  pill?: ReactNode
  /** A few muted words right after the figure: « 8 735 € par an ». */
  beside?: string
  /** Beside the figure, at its end. */
  aside?: ReactNode
  /** Opens what the figure is made of. */
  onOpen?: () => void
  children?: ReactNode
}) {
  const theme = useTheme()
  const passed = useHeadFigure({ value, name })
  const figure = (
    <>
      <Label end={labelEnd}>{label}</Label>
      <View
        ref={passed}
        collapsable={false}
        style={{
          flexDirection: 'row',
          alignItems: beside ? 'baseline' : 'center',
          gap: beside ? 11 : 6,
        }}
      >
        <T
          size={SIZES[size]}
          weight="figure"
          color={tone === 'plain' ? undefined : theme[tone]}
          tabular
          maxFontSizeMultiplier={1}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={{ flexShrink: 1 }}
        >
          {value}
        </T>
        {beside && (
          <T size={16.5} color={theme.muted} tabular numberOfLines={1}>
            {beside}
          </T>
        )}
        {onOpen && <ChevronRight size={24} color={theme.muted} />}
      </View>
    </>
  )
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 5,
        }}
      >
        {onOpen ? (
          <Press
            sink={0.98}
            accessibilityLabel={[label, value].filter(Boolean).join(', ')}
            onPress={onOpen}
            style={{ flex: 1 }}
          >
            {figure}
          </Press>
        ) : (
          <View style={{ flex: 1 }}>{figure}</View>
        )}
        {aside}
      </View>
      {pill}
      {children}
    </View>
  )
}

/** The few words over the figure, and what sits at the end of their line. */
function Label({ end, children }: { end: ReactNode; children?: string }) {
  const theme = useTheme()
  const words = children ? (
    <T size={16.5} color={theme.muted} style={{ flexShrink: 1 }}>
      {children}
    </T>
  ) : null
  if (!end) return words
  return (
    <View
      style={{
        gap: 12,
        minHeight: 32,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {words}
      {end}
    </View>
  )
}

const DOT = 14
const TURN = Math.PI * (DOT / 2)

/** How far a month's figures go: a dot filling like a clock, a few words. */
export function FigurePill({
  fill,
  children,
}: {
  /** The part of the month known, 0 to 1. */
  fill: number
  children: string
}) {
  const theme = useTheme()
  const share = Math.min(Math.max(fill, 0), 1)
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        maxWidth: '100%',
        marginHorizontal: 5,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 99,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <Svg width={DOT} height={DOT}>
        <Circle
          cx={DOT / 2}
          cy={DOT / 2}
          r={DOT / 2}
          fill={theme.primary}
          fillOpacity={0.22}
        />
        {/* A stroke as wide as its circle is a slice of a pie. */}
        <Circle
          cx={DOT / 2}
          cy={DOT / 2}
          r={DOT / 4}
          fill="none"
          stroke={theme.primary}
          strokeWidth={DOT / 2}
          strokeDasharray={`${share * TURN} ${TURN}`}
          rotation={-90}
          origin={`${DOT / 2}, ${DOT / 2}`}
        />
      </Svg>
      <T
        size={15.5}
        color={theme.muted}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {children}
      </T>
    </View>
  )
}
