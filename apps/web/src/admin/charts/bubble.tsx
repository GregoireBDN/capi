import { cn } from '@capi/ui'
import type { Tester } from '@capi/shared/usage-reading'
import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { colorOf } from './bead'

/** What the bubble says of the mark under the pointer. */
export interface Said {
  title: string
  rows?: readonly { name: string; value?: string; color?: string }[]
}

/** The same words for who cannot point at a mark. */
export const labelOf = ({ title, rows = [] }: Said) =>
  [title, ...rows.map((row) => [row.name, row.value].join(' ').trim())].join(
    ', ',
  )

/** People as rows of a bubble, each in their colour. */
export const peopleRows = (people: readonly Tester[]) =>
  people.map((t) => ({ name: t.name, color: colorOf(t) }))

interface Place {
  /** The mark it speaks of. */
  mark: string
  said: Said
  x: number
  y: number
  /** On the pointer's left, past the middle of the chart. */
  left: boolean
}

/**
 * The bubble at the pointer, as Capi's charts have it: it says what is under
 * the finger, and the page's own figure never moves. `over` goes on each
 * mark, `box` on their positioned parent.
 */
export function useBubble() {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<Place | null>(null)
  const over = (mark: string, said: Said) => {
    const put = (e: PointerEvent) => {
      const frame = box.current?.getBoundingClientRect()
      if (!frame) return
      const x = e.clientX - frame.left
      const left = x > frame.width / 2
      setAt({ mark, said, x, y: e.clientY - frame.top, left })
    }
    return {
      onPointerMove: put,
      onPointerDown: (e: PointerEvent) => {
        // A finger goes on from one mark to the next.
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          e.currentTarget.releasePointerCapture(e.pointerId)
        put(e)
      },
      onPointerLeave: () => setAt(null),
      onPointerCancel: () => setAt(null),
    }
  }
  return {
    box,
    over,
    bubble: at && <Bubble {...at} />,
    on: at?.mark ?? null,
  }
}

/** Under this height there is no room over the pointer. */
const ROOM_ABOVE = 90
/** More rows than this stand in two columns. */
const ONE_COLUMN = 6

function Bubble({ said, x, y, left }: Place) {
  const rows = said.rows ?? []
  const across = left ? 'calc(-100% - 14px)' : '14px'
  return (
    <div
      aria-hidden
      className="glass-panel rounded-control text-popover-foreground pointer-events-none absolute z-20 grid w-max min-w-32 gap-1.5 px-2.5 py-2 text-xs"
      style={{
        left: x,
        top: y,
        transform: `translate(${across}, ${y > ROOM_ABOVE ? '-100%' : '8px'})`,
      }}
    >
      <span className="font-medium first-letter:uppercase">{said.title}</span>
      <span
        className={cn(
          'grid gap-x-4 gap-y-1.5',
          rows.length > ONE_COLUMN && 'grid-cols-2',
        )}
      >
        {rows.map((row, i) => (
          <span key={i} className="flex items-center gap-2">
            {row.color && (
              <i
                className="size-2 shrink-0 rounded-full"
                style={{ background: row.color }}
              />
            )}
            <span className="text-muted-foreground max-w-32 truncate">
              {row.name}
            </span>
            {row.value && (
              <span className="ml-auto pl-3 font-semibold tabular-nums">
                {row.value}
              </span>
            )}
          </span>
        ))}
      </span>
    </div>
  )
}
