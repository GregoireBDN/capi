/**
 * Geometry of a proportional flow (#998, the owner's « B · Cartes »):
 * sources stacked on the left, cards on the right as tall as their share
 * (never under a touch target), ribbons filling the cards top-down from
 * the sources in order, so no two ribbons cross.
 */

export interface FlowNode {
  key: string
  amountCents: number
}

export interface PlacedNode<T extends FlowNode> {
  node: T
  /** Top and height of the node's own share, in px. */
  y: number
  h: number
  /** Top and height of its card (at least `MIN_CARD`), in px. */
  boxY: number
  boxH: number
}

export interface Ribbon {
  from: string
  to: string
  /** Top and bottom on the source side, then on the card side, in px. */
  y0: number
  y1: number
  z0: number
  z1: number
}

/** The height the whole flow is drawn on, in px. */
export const FLOW_HEIGHT = 420
/** A card is never smaller than a touch target and its line. */
export const MIN_CARD = 52
const CARD_GAP = 10
const SOURCE_GAP = 12
/** Third column (from 1024px): a category's label, not a touch target. */
const MIN_PART = 34
const PART_GAP = 6
/** A source's label may move this far around a thin span, in px. */
const LABEL_SPAN = 120
const LABEL_MARGIN = 18

function stack<T extends FlowNode>(
  nodes: T[],
  scale: number,
  { gap, min }: { gap: number; min: number },
): PlacedNode<T>[] {
  let top = 0
  return nodes.map((node) => {
    const h = node.amountCents * scale
    const boxH = Math.max(h, min)
    const placed = { node, y: top + (boxH - h) / 2, h, boxY: top, boxH }
    top += boxH + gap
    return placed
  })
}

/** Ribbons from each source to the cards it filled, in order. */
function ribbons<TSource extends FlowNode, TTarget extends FlowNode>(
  sources: PlacedNode<TSource>[],
  targets: PlacedNode<TTarget>[],
  scale: number,
): Ribbon[] {
  const out: Ribbon[] = []
  let t = 0
  let filled = 0
  for (const source of sources) {
    let left = source.node.amountCents
    let used = 0
    while (left > 0 && t < targets.length) {
      const target = targets[t]
      const cents = Math.min(left, target.node.amountCents - filled)
      const h = cents * scale
      const z0 = target.y + filled * scale
      out.push({
        from: source.node.key,
        to: target.node.key,
        y0: source.y + used,
        y1: source.y + used + h,
        z0,
        z1: z0 + h,
      })
      left -= cents
      used += h
      filled += cents
      if (filled >= target.node.amountCents) {
        t++
        filled = 0
      }
    }
  }
  return out
}

export function layoutFlow<TSource extends FlowNode, TTarget extends FlowNode>(
  sources: TSource[],
  targets: TTarget[],
) {
  const total = Math.max(
    sources.reduce((sum, s) => sum + s.amountCents, 0),
    1,
  )
  const scale = FLOW_HEIGHT / total
  const placedTargets = stack(targets, scale, { gap: CARD_GAP, min: MIN_CARD })
  const placedSources = stack(sources, scale, { gap: SOURCE_GAP, min: 0 })
  const last = placedTargets.at(-1)
  const lastSource = placedSources.at(-1)
  const height = Math.max(
    last ? last.boxY + last.boxH : 0,
    lastSource ? lastSource.y + lastSource.h : 0,
  )
  return {
    sources: placedSources,
    targets: placedTargets,
    ribbons: ribbons(placedSources, placedTargets, scale),
    height,
    scale,
  }
}

/**
 * Three columns, Finary-like (the owner's « B », 2026-12-12): the flow of
 * `layoutFlow`, then each target flowing on to its parts, in order.
 */
export function layoutDeep<
  TSource extends FlowNode,
  TTarget extends FlowNode,
  TPart extends FlowNode,
>(sources: TSource[], targets: TTarget[], parts: TPart[]) {
  const first = layoutFlow(sources, targets)
  const placedParts = stack(parts, first.scale, {
    gap: PART_GAP,
    min: MIN_PART,
  })
  const last = placedParts.at(-1)
  return {
    ...first,
    parts: placedParts,
    partRibbons: ribbons(first.targets, placedParts, first.scale),
    height: Math.max(first.height, last ? last.boxY + last.boxH : 0),
  }
}

/**
 * Where a source's label sits: by its span (a little around it when the
 * span is thin), as far as it can from the labels already drawn on the same
 * height (they would overlap on a phone).
 */
export function labelY(
  span: { y: number; h: number },
  taken: number[],
  height: number,
) {
  const reach = Math.max(0, (LABEL_SPAN - span.h) / 2)
  const from = Math.max(LABEL_MARGIN, span.y - reach)
  const to = Math.min(height - LABEL_MARGIN, span.y + span.h + reach)
  let best = span.y + span.h / 2
  let bestGap = -1
  for (let y = from; y <= to; y += 4) {
    const gap = Math.min(...taken.map((t) => Math.abs(t - y)), Infinity)
    if (gap > bestGap + 0.5) {
      best = y
      bestGap = gap
    }
  }
  return best
}

/** A ribbon's path, x from 0 to `width`, an S curve between both sides. */
export function ribbonPath(ribbon: Ribbon, width: number): string {
  const m = width / 2
  return [
    `M0,${ribbon.y0}`,
    `C${m},${ribbon.y0} ${m},${ribbon.z0} ${width},${ribbon.z0}`,
    `L${width},${ribbon.z1}`,
    `C${m},${ribbon.z1} ${m},${ribbon.y1} 0,${ribbon.y1}`,
    'Z',
  ].join(' ')
}
