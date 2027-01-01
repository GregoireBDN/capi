import { cn, formatWholeEuros, IconDisc } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { MoneyFlowBlockDto, MoneyFlowDto } from '#/api/types.gen'
import { flowShare, STRONG_SOURCES } from '@capi/shared/money-flow'
import { layoutFlow, ribbonPath } from '@capi/shared/money-flow-layout'
import type { PlacedNode } from '@capi/shared/money-flow-layout'
import { BLOCK_ICONS, BLOCK_LOOKS, SOURCE_LOOKS } from './blocks'

/** A source's or a block's bar, in px. */
const BAR = 8
/** The ribbons' share of the width: the cards keep the rest. */
const RIBBONS = 'var(--ribbons)'
const RIBBON_WIDTHS = '[--ribbons:20%] @max-[320px]:[--ribbons:14%]'
/** A card this tall has the room for its share under its name. */
const TWO_LINES = 66
/** As round as a list's card, fully round when it is low. */
const RADIUS = 26

/**
 * The month's money as a flow on a phone (#1552, the app's `FlowDiagram`):
 * what came in as bars on the left, ribbons to one card per block, each as
 * tall as its share and never under a touch target. A card opens its
 * block's page.
 */
export function FlowDiagram({ data }: { data: MoneyFlowDto }) {
  const layout = layoutFlow(data.sources, data.blocks)
  const total = data.blocks.reduce((sum, block) => sum + block.amountCents, 0)
  const from = data.sources
    .map(
      (source) =>
        `${SOURCE_LOOKS[source.key].name} ${formatWholeEuros(source.amountCents)}`,
    )
    .join(', ')
  return (
    <div className="@container">
      <div
        className={cn('relative', RIBBON_WIDTHS)}
        style={{ height: layout.height }}
      >
        <svg
          role="img"
          aria-label={`D’où vient l’argent : ${from}`}
          className="absolute top-0"
          style={{ left: BAR, width: RIBBONS, height: layout.height }}
          viewBox={`0 0 100 ${layout.height}`}
          preserveAspectRatio="none"
        >
          {layout.ribbons.map((ribbon) => {
            const strong = STRONG_SOURCES.has(ribbon.from)
            const look = strong
              ? SOURCE_LOOKS[ribbon.from as keyof typeof SOURCE_LOOKS]
              : BLOCK_LOOKS[ribbon.to as keyof typeof BLOCK_LOOKS]
            return (
              <path
                key={`${ribbon.from}-${ribbon.to}`}
                d={ribbonPath(ribbon, 100)}
                fill={look.color}
                opacity={strong ? 0.45 : 0.3}
              />
            )
          })}
        </svg>
        {layout.sources.map((placed) => (
          <Bar
            key={placed.node.key}
            placed={placed}
            left="0px"
            color={SOURCE_LOOKS[placed.node.key].color}
          />
        ))}
        {layout.targets.map((placed) => (
          <Bar
            key={placed.node.key}
            placed={placed}
            left={`calc(${BAR}px + ${RIBBONS})`}
            color={BLOCK_LOOKS[placed.node.key].color}
          />
        ))}
        <ul>
          {layout.targets.map((placed) => (
            <li key={placed.node.key}>
              <BlockCard
                placed={placed}
                share={flowShare(placed.node.amountCents, total)}
                month={data.month}
              />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Bar({
  placed: { y, h },
  left,
  color,
}: {
  placed: PlacedNode<MoneyFlowDto['sources'][number] | MoneyFlowBlockDto>
  left: string
  color: string
}) {
  return (
    <span
      aria-hidden
      className="absolute rounded-[3px]"
      style={{
        left,
        top: y,
        width: BAR,
        height: Math.max(h, 3),
        background: color,
      }}
    />
  )
}

function BlockCard({
  placed: { node, boxY, boxH },
  share,
  month,
}: {
  placed: PlacedNode<MoneyFlowBlockDto>
  share: string | undefined
  month: string
}) {
  const look = BLOCK_LOOKS[node.key]
  const Icon = BLOCK_ICONS[node.key]
  const amount = formatWholeEuros(node.amountCents)
  return (
    <Link
      to="/money-flow/$block"
      params={{ block: node.key }}
      search={{ month }}
      aria-label={[look.name, amount, share].filter(Boolean).join(', ')}
      className="card-surface focus-visible:ring-ring/50 absolute right-0 flex items-center gap-[10px] pr-[14px] pl-[10px] text-xs outline-none focus-visible:ring-[3px] active:brightness-95"
      style={{
        left: `calc(${2 * BAR + 6}px + ${RIBBONS})`,
        top: boxY,
        height: boxH,
        borderRadius: Math.min(boxH / 2, RADIUS),
      }}
    >
      <IconDisc
        color={look.color}
        tone="tint"
        className="size-[32px] @max-[320px]:hidden [&_svg]:size-[16px]"
      >
        <Icon />
      </IconDisc>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-semibold">{look.name}</span>
        {share && boxH >= TWO_LINES && (
          <span className="text-muted-foreground block text-[0.66rem] tabular-nums">
            {share}
          </span>
        )}
      </span>
      <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">
        {amount}
      </span>
    </Link>
  )
}
