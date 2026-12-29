import { cn } from '@capi/ui'
import type { ReactNode } from 'react'
import { labelOf, useBubble } from './bubble'
import type { Said } from './bubble'

export interface Column {
  key: string
  value: number
  /** Over it. */
  head?: ReactNode
  /** Under it. */
  foot: ReactNode
  said: Said
}

const LOWEST = 12
/** What stands over a column. */
const HEAD = 28

/** Time by day: everyone's, or one person's. */
export function Columns({
  items,
  height,
}: {
  items: readonly Column[]
  height: number
}) {
  const { box, over, bubble, on } = useBubble()
  const most = Math.max(...items.map((i) => i.value), 1)
  const room = height - (items.some((i) => i.head) ? HEAD : 0)
  const tall = (value: number) => (value / most) * room
  const grid = {
    gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
  }
  return (
    <div ref={box} className="relative touch-pan-y">
      <ul className="relative grid items-end" style={{ height, ...grid }}>
        {items.map((item) => (
          <li
            key={item.key}
            {...over(item.key, item.said)}
            aria-label={labelOf(item.said)}
            className={cn(
              'relative z-[1] flex h-full flex-col items-center justify-end gap-1.5 transition-opacity',
              on !== null && on !== item.key && 'opacity-40',
            )}
          >
            {item.head}
            <Bar height={tall(item.value)} />
          </li>
        ))}
      </ul>
      <div aria-hidden className="mt-2 grid" style={grid}>
        {items.map((item) => (
          <span
            key={item.key}
            className="flex min-w-0 flex-col items-center text-center text-xs"
          >
            {item.foot}
          </span>
        ))}
      </div>
      {bubble}
    </div>
  )
}

function Bar({ height }: { height: number }) {
  return (
    <span
      className={cn(
        'w-[72%] max-w-6 shrink-0 rounded-full',
        height > 0 ? 'rise-in bg-primary' : 'bg-foreground/9 h-1.5',
      )}
      style={height > 0 ? { height: Math.max(LOWEST, height) } : undefined}
    />
  )
}
