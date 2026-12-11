import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'
import { formatWholeEuros } from '#/lib/money'
import type { FlowLook } from './blocks'
import { layoutFlow, ribbonPath } from './layout'
import type { PlacedNode } from './layout'

export interface FlowItem {
  key: string
  amountCents: number
  look: FlowLook
  /** Name shown (the look's by default). */
  name?: string
  /** No disc: a category in a block's own page. */
  plain?: boolean
}

interface FlowChartProps {
  sources: FlowItem[]
  cards: FlowItem[]
  /** With a month, each card opens its block's page. */
  month?: string
  label: string
}

/** Where the cards start: the ribbons take the rest on the left. */
const CARDS_LEFT = 'min(30%, 12rem)'
const SOURCE_WIDTH = 12
/** Ribbons from money taken back from savings stay pink all the way. */
const STRONG_SOURCES = new Set(['reserves', 'balance'])

/**
 * A proportional flow (#998, the owner's « B · Cartes »): the sources on the
 * left, a card per place on the right as tall as its share, ribbons
 * between. Few words: a disc, a name, an amount.
 */
export function FlowChart({ sources, cards, month, label }: FlowChartProps) {
  const layout = layoutFlow(sources, cards)
  const colorOf = new Map(
    [...sources, ...cards].map((item) => [item.key, item.look.color]),
  )
  return (
    <figure
      aria-label={label}
      className="relative"
      style={{ height: layout.height }}
    >
      <svg
        aria-hidden
        className="absolute top-0"
        style={{
          left: SOURCE_WIDTH,
          width: `calc(${CARDS_LEFT} - ${SOURCE_WIDTH}px)`,
          height: layout.height,
        }}
        viewBox={`0 0 100 ${layout.height}`}
        preserveAspectRatio="none"
      >
        {layout.ribbons.map((ribbon) => {
          const strong = STRONG_SOURCES.has(ribbon.from)
          return (
            <path
              key={`${ribbon.from}-${ribbon.to}`}
              d={ribbonPath(ribbon, 100)}
              fill={colorOf.get(strong ? ribbon.from : ribbon.to)}
              opacity={strong ? 0.45 : 0.3}
            />
          )
        })}
      </svg>
      {layout.sources.map((placed) => (
        <SourceBar key={placed.node.key} placed={placed} />
      ))}
      {layout.targets.map((placed) => (
        <Card key={placed.node.key} placed={placed} month={month} />
      ))}
    </figure>
  )
}

function SourceBar({ placed }: { placed: PlacedNode<FlowItem> }) {
  const { node } = placed
  return (
    <>
      <div
        className="absolute left-0 rounded-[4px]"
        style={{
          top: placed.y,
          height: Math.max(placed.h, 2),
          width: SOURCE_WIDTH,
          background: node.look.color,
        }}
      />
      {placed.h >= 24 && (
        <span
          className="text-foreground absolute text-xs font-semibold"
          style={{
            top: placed.y + 4,
            left: SOURCE_WIDTH + 6,
            textShadow: '0 0 3px var(--card), 0 0 3px var(--card)',
          }}
        >
          {node.name ?? node.look.name}
        </span>
      )}
    </>
  )
}

function Card({
  placed,
  month,
}: {
  placed: PlacedNode<FlowItem>
  month?: string
}) {
  const { node } = placed
  const color = node.look.color
  const style: CSSProperties = {
    top: placed.boxY,
    height: placed.boxH,
    left: CARDS_LEFT,
    background: `color-mix(in oklab, ${color} 16%, var(--card))`,
  }
  const className =
    'absolute right-0 flex items-center gap-2.5 rounded-[18px] pr-3 pl-4 text-left'
  const content: ReactNode = (
    <>
      <span
        aria-hidden
        className="absolute left-0 w-2 rounded-[3px]"
        style={{
          top: placed.y - placed.boxY,
          height: Math.max(placed.h, 2),
          background: color,
        }}
      />
      {!node.plain && (
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white"
          style={{ background: color }}
        >
          <span className="cap-trim">{node.look.initial}</span>
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-xs">{node.name ?? node.look.name}</span>
        <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(node.amountCents)}
        </span>
      </span>
    </>
  )
  if (month === undefined) {
    return (
      <div className={className} style={style}>
        {content}
      </div>
    )
  }
  return (
    <Link
      to="/money-flow/$block"
      params={{ block: node.key }}
      search={{ month }}
      className={cn(className, 'active:brightness-95')}
      style={style}
    >
      {content}
    </Link>
  )
}
