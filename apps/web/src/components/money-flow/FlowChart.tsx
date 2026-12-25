import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import { formatWholeEuros } from '@capi/shared/money'
import type { FlowLook } from './blocks'
import {
  labelY,
  layoutDeep,
  layoutFlow,
  ribbonPath,
} from '@capi/shared/money-flow-layout'
import type { PlacedNode, Ribbon } from '@capi/shared/money-flow-layout'

export interface FlowItem {
  key: string
  amountCents: number
  look: FlowLook
  /** Name shown (the look's by default). */
  name?: string
  /** Where it goes next: a third column from 1024px. */
  parts?: FlowItem[]
}

interface FlowChartProps {
  sources: FlowItem[]
  targets: FlowItem[]
  /** With a month, each target opens its block's page. */
  month?: string
  label: string
  /** Always landscape: the parts' column at any width (the preview). */
  wide?: boolean
}

/** A node's bar, in px. */
const BAR = 8
/** Ribbons from money taken back from savings stay pink all the way. */
const STRONG_SOURCES = new Set(['reserves', 'balance'])

/**
 * A proportional flow (#998), drawn like Finary (the owner's « B »,
 * 2026-12-12): thin bars, pale ribbons, a label « Nom · montant » on each
 * node, the sources' total first. A target that opens a page has its ›.
 * With parts, a third column shows them from 1024px.
 */
export function FlowChart(props: FlowChartProps) {
  if (!props.targets.some((t) => t.parts?.length)) {
    return <TwoColumns {...props} />
  }
  if (props.wide) return <ThreeColumns {...props} />
  return (
    <>
      <div className="lg:hidden">
        <TwoColumns {...props} />
      </div>
      <div className="hidden lg:block">
        <ThreeColumns {...props} />
      </div>
    </>
  )
}

function TwoColumns({ sources, targets, month, label }: FlowChartProps) {
  const layout = layoutFlow(sources, targets)
  const colors = colorsOf([...sources, ...targets])
  const centres = layout.targets.map((t) => t.boxY + t.boxH / 2)
  return (
    <figure
      aria-label={label}
      className="relative"
      style={{ height: layout.height }}
    >
      <Ribbons
        ribbons={layout.ribbons}
        colors={colors}
        height={layout.height}
        style={{ left: BAR, width: `calc(100% - ${2 * BAR}px)` }}
      />
      {sourceLabels(layout.sources, centres, layout.height).map(
        ({ placed, y }) => (
          <SourceNode key={placed.node.key} placed={placed} labelTop={y} />
        ),
      )}
      {layout.targets.map((placed) => (
        <TargetNode
          key={placed.node.key}
          placed={placed}
          month={month}
          right="0px"
          wide
        />
      ))}
    </figure>
  )
}

function ThreeColumns({ sources, targets, month, label }: FlowChartProps) {
  const parts = targets.flatMap((t) =>
    (t.parts ?? []).map((p) => ({ ...p, key: `${t.key}:${p.key}` })),
  )
  const layout = layoutDeep(sources, targets, parts)
  const colors = colorsOf([...sources, ...targets])
  const centres = layout.targets.map((t) => t.boxY + t.boxH / 2)
  return (
    <figure
      aria-label={label}
      className="relative"
      style={{ height: layout.height }}
    >
      <Ribbons
        ribbons={layout.ribbons}
        colors={colors}
        height={layout.height}
        style={{ left: BAR, width: `calc(50% - ${BAR}px)` }}
      />
      <Ribbons
        ribbons={layout.partRibbons}
        colors={colors}
        height={layout.height}
        style={{
          left: `calc(50% + ${BAR}px)`,
          width: `calc(50% - ${2 * BAR}px)`,
        }}
        faint
      />
      {sourceLabels(layout.sources, centres, layout.height).map(
        ({ placed, y }) => (
          <SourceNode key={placed.node.key} placed={placed} labelTop={y} />
        ),
      )}
      {layout.targets.map((placed) => (
        <TargetNode
          key={placed.node.key}
          placed={placed}
          month={month}
          right={`calc(50% - ${BAR}px)`}
        />
      ))}
      {layout.parts.map((placed) => (
        <TargetNode key={placed.node.key} placed={placed} right="0px" small />
      ))}
    </figure>
  )
}

/** Each source's label, away from the targets' and from each other's. */
function sourceLabels(
  sources: PlacedNode<FlowItem>[],
  centres: number[],
  height: number,
) {
  const taken = [...centres]
  return sources.map((placed) => {
    const y = labelY(placed, taken, height)
    taken.push(y)
    return { placed, y }
  })
}

const colorsOf = (items: FlowItem[]) =>
  new Map(items.map((item) => [item.key, item.look.color]))

function Ribbons({
  ribbons,
  colors,
  height,
  style,
  faint = false,
}: {
  ribbons: Ribbon[]
  colors: Map<string, string>
  height: number
  style: CSSProperties
  faint?: boolean
}) {
  return (
    <svg
      aria-hidden
      className="absolute top-0"
      style={{ ...style, height }}
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
    >
      {ribbons.map((ribbon) => {
        const strong = STRONG_SOURCES.has(ribbon.from)
        // A part's ribbon takes its block's colour (`block:part` keys).
        const to = faint ? ribbon.from : ribbon.to
        return (
          <path
            key={`${ribbon.from}-${ribbon.to}`}
            d={ribbonPath(ribbon, 100)}
            fill={colors.get(strong ? ribbon.from : to)}
            opacity={strong ? 0.45 : faint ? 0.2 : 0.3}
          />
        )
      })}
    </svg>
  )
}

function Bar({
  placed,
  side,
}: {
  placed: PlacedNode<FlowItem>
  side: CSSProperties
}) {
  return (
    <span
      aria-hidden
      className="absolute rounded-[3px]"
      style={{
        ...side,
        top: placed.y,
        height: Math.max(placed.h, 3),
        width: BAR,
        background: placed.node.look.color,
      }}
    />
  )
}

const PILL =
  'card-surface absolute flex -translate-y-1/2 items-center gap-1 rounded-full px-2.5 py-1 leading-tight whitespace-nowrap tabular-nums'

function PillText({ item, bold }: { item: FlowItem; bold?: boolean }) {
  return (
    <>
      <span className={cn('min-w-0 truncate', bold && 'font-semibold')}>
        {item.name ?? item.look.name}
      </span>
      <span aria-hidden className="text-muted-foreground">
        ·
      </span>
      <span className={cn('shrink-0', bold ? 'font-bold' : 'font-semibold')}>
        {formatWholeEuros(item.amountCents)}
      </span>
    </>
  )
}

/** A source: its bar on the left and its total, the first thing read. */
function SourceNode({
  placed,
  labelTop,
}: {
  placed: PlacedNode<FlowItem>
  labelTop: number
}) {
  return (
    <>
      <Bar placed={placed} side={{ left: 0 }} />
      <span
        className={cn(PILL, 'max-w-[calc(100%-2rem)] text-sm')}
        style={{ top: labelTop, left: BAR + 8 }}
      >
        <PillText item={placed.node} bold />
      </span>
    </>
  )
}

/** A target: its bar and its label, a link with its › when it opens. */
function TargetNode({
  placed,
  month,
  right,
  small = false,
  wide = false,
}: {
  placed: PlacedNode<FlowItem>
  month?: string
  right: string
  small?: boolean
  /** Alone on its side: as wide as the flow. */
  wide?: boolean
}) {
  const { node } = placed
  const style = {
    top: placed.boxY + placed.boxH / 2,
    right: `calc(${right} + ${BAR + 8}px)`,
  }
  const text = cn(
    small ? 'text-[0.68rem]' : 'text-[min(0.75rem,4.2vw)]',
    wide ? 'max-w-[calc(100%-2rem)]' : 'max-w-[calc(50%-2rem)]',
  )
  return (
    <>
      <Bar placed={placed} side={{ right }} />
      {month === undefined ? (
        <span className={cn(PILL, text)} style={style}>
          <PillText item={node} />
        </span>
      ) : (
        <Link
          to="/money-flow/$block"
          params={{ block: node.key }}
          search={{ month }}
          className={cn(PILL, text, 'touch-hitbox pr-1.5 active:brightness-95')}
          style={style}
        >
          <PillText item={node} />
          <ChevronRightIcon
            aria-hidden
            className="size-4 shrink-0"
            style={{ color: node.look.color }}
          />
        </Link>
      )}
    </>
  )
}
