import { formatMonth } from '@capi/shared/calendar'
import {
  BLOCK_NAMES,
  FLOW_TITLE,
  partName,
  SOURCE_NAMES,
  STRONG_SOURCES,
} from '@capi/shared/money-flow'
import { labelY, layoutDeep, ribbonPath } from '@capi/shared/money-flow-layout'
import type { PlacedNode, Ribbon } from '@capi/shared/money-flow-layout'
import { formatWholeEuros } from '@capi/shared/money'
import { FLOW_SOURCE_TONES } from '@capi/shared/tones'
import { ChevronRight } from 'lucide-react-native'
import type { Ref } from 'react'
import { View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { G, Path, Rect, Svg } from 'react-native-svg'
import type { MoneyFlowDto } from '#/api/types.gen'
import { PAPER } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { T } from '#/ui/T'
import { BLOCK_LOOKS } from './looks'

/** A node's bar, in points. */
const BAR = 8
/** From a bar to its label. */
const BESIDE = 8
/** The preview's width, before it is shrunk into its card. */
const DRAWN = 960
/** The picture is this much wider than high: a phone held sideways. */
const PAPER_SHAPE = 2
const PAPER_PAD = 30
const PAPER_TITLE = 64

interface Item {
  key: string
  amountCents: number
  name: string
  color: string
}

/** The flow's places with their names and colours, and where each one goes. */
function placesOf(data: MoneyFlowDto, theme: Theme) {
  const sources: Item[] = data.sources.map(({ key, amountCents }) => ({
    key,
    amountCents,
    name: SOURCE_NAMES[key],
    color: theme[FLOW_SOURCE_TONES[key]],
  }))
  const blocks: Item[] = data.blocks.map(({ key, amountCents }) => ({
    key,
    amountCents,
    name: BLOCK_NAMES[key],
    color: theme[BLOCK_LOOKS[key].tone],
  }))
  const parts: Item[] = data.blocks.flatMap((block) =>
    block.parts.map((part) => ({
      key: `${block.key}:${part.key}`,
      amountCents: part.amountCents,
      name: partName(part),
      color: theme[BLOCK_LOOKS[block.key].tone],
    })),
  )
  return layoutDeep(sources, blocks, parts)
}

type Places = ReturnType<typeof placesOf>

/** The three columns, as Finary draws them (the owner's « B », 2026-12-12). */
function Flow({
  places,
  width,
  theme,
  opens = false,
}: {
  places: Places
  width: number
  theme: Theme
  /** A block's label has its ›. */
  opens?: boolean
}) {
  const middle = width / 2
  return (
    <View style={{ width, height: places.height }}>
      <Lines places={places} width={width} />
      {sourceLabels(places).map(({ node, y }) => (
        <Label
          key={node.key}
          item={node}
          theme={theme}
          size={19}
          bold
          place={{ left: BAR + BESIDE, y }}
        />
      ))}
      {places.targets.map(({ node, boxY, boxH }) => (
        <Label
          key={node.key}
          item={node}
          theme={theme}
          size={16.5}
          opens={opens}
          place={{ right: middle + BESIDE, y: boxY + boxH / 2 }}
        />
      ))}
      {places.parts.map(({ node, boxY, boxH }) => (
        <Label
          key={node.key}
          item={node}
          theme={theme}
          size={15}
          place={{ right: BAR + BESIDE, y: boxY + boxH / 2 }}
        />
      ))}
    </View>
  )
}

/** Each source's label, away from the blocks' and from each other's. */
function sourceLabels({ sources, targets, height }: Places) {
  const taken = targets.map(({ boxY, boxH }) => boxY + boxH / 2)
  return sources.map((placed) => {
    const y = labelY(placed, taken, height)
    taken.push(y)
    return { node: placed.node, y }
  })
}

/** The ribbons and the bars of the three columns. */
function Lines({ places, width }: { places: Places; width: number }) {
  const { sources, targets, parts, ribbons, partRibbons, height } = places
  const colors = new Map(
    [...sources, ...targets].map(({ node }) => [node.key, node.color]),
  )
  const middle = width / 2
  const path = (ribbon: Ribbon, across: number, faint: boolean) => {
    const strong = STRONG_SOURCES.has(ribbon.from)
    return (
      <Path
        key={`${ribbon.from}-${ribbon.to}`}
        d={ribbonPath(ribbon, across)}
        // A part's ribbon takes its block's colour.
        fill={colors.get(strong || faint ? ribbon.from : ribbon.to)}
        opacity={strong ? 0.45 : faint ? 0.2 : 0.3}
      />
    )
  }
  const bar = ({ node, y, h }: PlacedNode<Item>, x: number) => (
    <Rect
      key={node.key}
      x={x}
      y={y}
      width={BAR}
      height={Math.max(h, 3)}
      rx={3}
      fill={node.color}
    />
  )
  return (
    <Svg width={width} height={height} style={{ position: 'absolute' }}>
      <G x={BAR}>{ribbons.map((one) => path(one, middle - BAR, false))}</G>
      <G x={middle + BAR}>
        {partRibbons.map((one) => path(one, middle - 2 * BAR, true))}
      </G>
      {sources.map((placed) => bar(placed, 0))}
      {targets.map((placed) => bar(placed, middle))}
      {parts.map((placed) => bar(placed, width - BAR))}
    </Svg>
  )
}

/** « Nom · montant » on a white pill, its middle at `y`. */
function Label({
  item,
  theme,
  size,
  bold = false,
  opens = false,
  place: { y, ...side },
}: {
  item: Item
  theme: Theme
  size: number
  bold?: boolean
  opens?: boolean
  place: { y: number; left?: number; right?: number }
}) {
  const height = Math.round(size * 1.9)
  const text = { size, color: theme.foreground, allowFontScaling: false }
  return (
    <View
      style={{
        ...side,
        position: 'absolute',
        top: y - height / 2,
        height,
        gap: 5,
        paddingLeft: 14,
        paddingRight: opens ? 8 : 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: height / 2,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <T {...text} weight={bold ? 600 : 400}>
        {item.name}
      </T>
      <T {...text} color={theme.muted}>
        ·
      </T>
      <T {...text} weight={bold ? 700 : 600} tabular>
        {formatWholeEuros(item.amountCents)}
      </T>
      {opens && <ChevronRight size={22} color={item.color} />}
    </View>
  )
}

/** The whole flow, shrunk to `width`: what it is, more than what it says. */
export function FlowPreview({
  data,
  theme,
  width,
}: {
  data: MoneyFlowDto
  theme: Theme
  width: number
}) {
  const places = placesOf(data, theme)
  const scale = width / DRAWN
  return (
    <View style={{ width, height: places.height * scale, overflow: 'hidden' }}>
      <View
        style={{
          width: DRAWN,
          transformOrigin: 'top left',
          transform: [{ scale }],
        }}
      >
        <Flow places={places} width={DRAWN} theme={theme} opens />
      </View>
    </View>
  )
}

/** The size of the picture below. */
export function paperSize(data: MoneyFlowDto) {
  const { height } = placesOf(data, PAPER)
  const whole = PAPER_TITLE + height + 2 * PAPER_PAD
  return { width: whole * PAPER_SHAPE, height: whole }
}

/** The flow as the picture one sends: always light, its title on top. */
export function FlowPaper({
  data,
  ref,
}: {
  data: MoneyFlowDto
  ref?: Ref<ViewInstance>
}) {
  const size = paperSize(data)
  return (
    <View
      ref={ref}
      // Kept by the phone as one view, so that it can be captured.
      collapsable={false}
      style={{
        ...size,
        padding: PAPER_PAD,
        backgroundColor: PAPER.card,
      }}
    >
      <View style={{ height: PAPER_TITLE }}>
        <T
          size={28}
          weight={700}
          color={PAPER.foreground}
          allowFontScaling={false}
        >
          {`${FLOW_TITLE} · ${formatMonth(data.month)}`}
        </T>
      </View>
      <Flow
        places={placesOf(data, PAPER)}
        width={size.width - 2 * PAPER_PAD}
        theme={PAPER}
      />
    </View>
  )
}
