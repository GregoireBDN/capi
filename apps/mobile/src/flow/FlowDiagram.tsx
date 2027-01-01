import {
  BLOCK_NAMES,
  flowShare,
  SOURCE_NAMES,
  STRONG_SOURCES,
} from '@capi/shared/money-flow'
import { layoutFlow, ribbonPath } from '@capi/shared/money-flow-layout'
import { formatWholeEuros } from '@capi/shared/money'
import { FLOW_SOURCE_TONES } from '@capi/shared/tones'
import { useState } from 'react'
import { View } from 'react-native'
import { Path, Svg } from 'react-native-svg'
import type { MoneyFlowDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { BLOCK_LOOKS } from './looks'
import { openBlock } from './open'

/** A source's or a block's bar, in points. */
const BAR = 8
const GAP = 6
/** A card this tall has the room for its share under its name. */
const TWO_LINES = 66
/** The ribbons' share of the width: the cards keep the rest. */
const RIBBONS = 0.2
const RIBBONS_SMALL = 0.14
const NARROW = 360

/**
 * The month's money as a flow (#998), drawn for a phone held upright: what
 * came in as bars on the left, ribbons to one card per block, each as tall
 * as its share and never under a touch target. A card opens its block's
 * page. Money taken back from the reserves or the account keeps its colour
 * along its ribbon.
 */
export function FlowDiagram({ data }: { data: MoneyFlowDto }) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const layout = layoutFlow(data.sources, data.blocks)
  const total = data.blocks.reduce((sum, block) => sum + block.amountCents, 0)
  const small = width < NARROW - 40
  const ribbons = Math.round(width * (small ? RIBBONS_SMALL : RIBBONS))
  const cards = BAR + ribbons + BAR + GAP
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: layout.height }}
    >
      {width > 0 && (
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`D’où vient l’argent : ${data.sources
              .map(
                (source) =>
                  `${SOURCE_NAMES[source.key]} ${formatWholeEuros(source.amountCents)}`,
              )
              .join(', ')}`}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: cards - GAP,
              height: layout.height,
            }}
          >
            <Svg width={cards - GAP} height={layout.height}>
              {layout.ribbons.map((ribbon) => {
                const strong = STRONG_SOURCES.has(ribbon.from)
                const tone = strong
                  ? FLOW_SOURCE_TONES[
                      ribbon.from as keyof typeof FLOW_SOURCE_TONES
                    ]
                  : BLOCK_LOOKS[ribbon.to as keyof typeof BLOCK_LOOKS].tone
                return (
                  <Path
                    key={`${ribbon.from}-${ribbon.to}`}
                    d={ribbonPath(ribbon, ribbons)}
                    x={BAR}
                    fill={theme[tone]}
                    opacity={strong ? 0.45 : 0.3}
                  />
                )
              })}
            </Svg>
            {layout.sources.map(({ node, y, h }) => (
              <View
                key={node.key}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: y,
                  width: BAR,
                  height: Math.max(h, 3),
                  borderRadius: 3,
                  backgroundColor: theme[FLOW_SOURCE_TONES[node.key]],
                }}
              />
            ))}
            {layout.targets.map(({ node, y, h }) => (
              <View
                key={node.key}
                style={{
                  position: 'absolute',
                  left: BAR + ribbons,
                  top: y,
                  width: BAR,
                  height: Math.max(h, 3),
                  borderRadius: 3,
                  backgroundColor: theme[BLOCK_LOOKS[node.key].tone],
                }}
              />
            ))}
          </View>
          {layout.targets.map(({ node, boxY, boxH }) => {
            const look = BLOCK_LOOKS[node.key]
            const name = BLOCK_NAMES[node.key]
            const amount = formatWholeEuros(node.amountCents)
            const share = flowShare(node.amountCents, total)
            return (
              <Press
                key={node.key}
                sink={0.98}
                accessibilityLabel={[name, amount, share]
                  .filter(Boolean)
                  .join(', ')}
                onPress={() => openBlock(node.key, data.month)}
                style={{
                  position: 'absolute',
                  left: cards,
                  right: 0,
                  top: boxY,
                  height: boxH,
                  borderRadius: Math.min(boxH / 2, 26),
                  paddingLeft: 10,
                  paddingRight: 14,
                  gap: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: theme.card,
                  boxShadow: theme.shadow,
                }}
              >
                {!small && (
                  <Disc icon={look.icon} color={theme[look.tone]} size={32} />
                )}
                <View style={{ flex: 1 }}>
                  <T
                    size={16.5}
                    weight={600}
                    numberOfLines={1}
                    maxFontSizeMultiplier={TIGHT_TEXT}
                  >
                    {name}
                  </T>
                  {share && boxH >= TWO_LINES && (
                    <T
                      size={14.5}
                      color={theme.muted}
                      tabular
                      maxFontSizeMultiplier={TIGHT_TEXT}
                    >
                      {share}
                    </T>
                  )}
                </View>
                <T
                  size={16.5}
                  weight={700}
                  tabular
                  numberOfLines={1}
                  maxFontSizeMultiplier={TIGHT_TEXT}
                  style={{ flexShrink: 0 }}
                >
                  {amount}
                </T>
              </Press>
            )
          })}
        </>
      )}
    </View>
  )
}
