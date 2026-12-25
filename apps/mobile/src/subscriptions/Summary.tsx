import { View } from 'react-native'
import { Circle, Svg } from 'react-native-svg'
import { formatWholeEuros } from '@capi/shared/money'
import type { RecurringPart } from '@capi/shared/recurring-page'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { bandFill } from './BandCard'
import { SECTIONS } from './sections'

/** Each part's section on the page, for its colour and its place. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

/** A tile's name: short, so it stays whole on a small phone. */
const TILE_LABELS = {
  subscriptions: 'Abonnements',
  fixed: 'Charges fixes',
  variable: 'Variables',
} as const

const WIDTH = 256
const STROKE = 26
const RADIUS = (WIDTH - STROKE) / 2
const HEIGHT = WIDTH / 2 + 8
/** The gauge is the top half of the ring. */
const HALF = Math.PI * RADIUS
const GAP = 7

/**
 * The page's answer (#545): what the recurring debits cost each month, under
 * the arch of a half ring of their sections' colours, what that makes in a
 * year, and a tile per section.
 */
export function Summary({
  parts,
  onSection,
}: {
  parts: readonly RecurringPart[]
  /** A tile tapped: the page goes to that section's card. */
  onSection: (key: RecurringPart['key']) => void
}) {
  const theme = useTheme()
  const monthly = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearly = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  const total = Math.max(1, monthly)
  let start = 0
  const arcs = parts.map((part, index) => {
    const share = (part.monthlyCents / total) * HALF
    // A gap after each arc but the last: both ends of the gauge stay square.
    const room = index < parts.length - 1 ? GAP : 0
    const arc = { key: part.key, start, length: Math.max(6, share - room) }
    start += share
    return arc
  })
  return (
    <View style={{ gap: 18 }}>
      <View
        accessible
        accessibilityLabel={`Chaque mois : ${formatWholeEuros(monthly)}, ${formatWholeEuros(yearly)} par an`}
        style={{ width: WIDTH, height: HEIGHT, alignSelf: 'center' }}
      >
        <Svg width={WIDTH} height={HEIGHT}>
          {arcs.map((arc) => (
            <Circle
              key={arc.key}
              cx={WIDTH / 2}
              cy={WIDTH / 2}
              r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              stroke={theme[PART_SECTIONS[arc.key].tone]}
              strokeDasharray={`${arc.length} ${2 * HALF - arc.length}`}
              // A circle starts at three o'clock: half a turn back, then on.
              strokeDashoffset={-(HALF + arc.start)}
            />
          ))}
        </Svg>
        <View
          style={{
            position: 'absolute',
            left: STROKE + 8,
            right: STROKE + 8,
            bottom: 0,
            alignItems: 'center',
          }}
        >
          <T
            size={46}
            maxFontSizeMultiplier={TIGHT_TEXT}
            numberOfLines={1}
            adjustsFontSizeToFit
            weight="figure"
            style={{ lineHeight: 50 }}
          >
            {formatWholeEuros(monthly)}
          </T>
          <T
            size={14.5}
            color={theme.muted}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {`par mois · ${formatWholeEuros(yearly)} par an`}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {parts.map((part) => {
          const section = PART_SECTIONS[part.key]
          const Icon = section.icon
          const share = Math.round((part.monthlyCents / total) * 100)
          return (
            <Press
              key={part.key}
              sink={0.97}
              accessibilityLabel={`${section.title} : ${formatWholeEuros(part.monthlyCents)} par mois, ${share} %`}
              onPress={() => onSection(part.key)}
              style={{
                flex: 1,
                borderRadius: 20,
                padding: 11,
                gap: 9,
                backgroundColor: bandFill(theme[section.tone]),
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#ffffff33',
                  }}
                >
                  <Icon size={17} color="#ffffff" />
                </View>
                <T
                  size={12.5}
                  weight={700}
                  color="#ffffff"
                  tabular
                  allowFontScaling={false}
                >
                  {`${share} %`}
                </T>
              </View>
              <View>
                <T
                  size={13.5}
                  color="#ffffffe6"
                  numberOfLines={1}
                  maxFontSizeMultiplier={TIGHT_TEXT}
                >
                  {TILE_LABELS[part.key]}
                </T>
                <T
                  size={25}
                  color="#ffffff"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={TIGHT_TEXT}
                  weight="figure"
                >
                  {formatWholeEuros(part.monthlyCents)}
                </T>
              </View>
            </Press>
          )
        })}
      </View>
    </View>
  )
}
