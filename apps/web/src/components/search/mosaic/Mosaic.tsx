import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { cn } from '@capi/ui'
import {
  MOSAIC_BEAT_MS,
  MOSAIC_EDGE,
  MOSAIC_ROW,
  MOSAIC_TITLE,
  mosaicRows,
} from '@capi/shared/ask-mosaic'
import type { MosaicTile } from '@capi/shared/ask-mosaic'
import { useModules } from '#/lib/modules'
import { Drawing } from './drawings'

/** With every page on, a computer has room for three columns. */
const EVERY_TILE = 6

const { share, min, max } = MOSAIC_ROW
const LEAST = `clamp(${min}px, ${share * 100}cqw, ${max}px)`

/** One tile after the other draws itself again: how many times each did. */
function useBeat(tiles: number): (at: number) => number {
  const [beat, setBeat] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setBeat((now) => now + 1), MOSAIC_BEAT_MS)
    return () => clearInterval(timer)
  }, [])
  return (at) => Math.floor((beat + tiles - 1 - at) / tiles)
}

/**
 * What can be asked, before the first question (#1670, the owner's « La
 * mosaïque », 2026-12-29): a tap asks.
 */
export function Mosaic({ onAsk }: { onAsk: (question: string) => void }) {
  const rows = mosaicRows(useModules())
  const tiles = rows.flatMap((row) => row.tiles)
  const drawn = useBeat(tiles.length)
  return (
    <div className="@container/mosaic h-full">
      <div
        role="group"
        aria-label={MOSAIC_TITLE}
        data-every={tiles.length === EVERY_TILE || undefined}
        className="poster-grid grid h-full grid-cols-2 gap-[10px] md:gap-[14px]"
        style={
          {
            '--rows': rows
              .map(
                ({ height }) =>
                  `minmax(calc(${height} * ${LEAST}), ${height}fr)`,
              )
              .join(' '),
          } as CSSProperties
        }
      >
        {tiles.map((tile, at) => (
          <Tile
            key={tile.page}
            tile={tile}
            at={at}
            drawn={drawn(at)}
            tall={at === 0 && tiles.length === EVERY_TILE}
            onAsk={onAsk}
          />
        ))}
      </div>
    </div>
  )
}

function Tile({
  tile: { question, label, tone, drawing, wide },
  at,
  drawn,
  tall,
  onAsk,
}: {
  tile: MosaicTile
  at: number
  /** How many times it drew itself again. */
  drawn: number
  /** The first one, two rows high on a computer. */
  tall: boolean
  onAsk: (question: string) => void
}) {
  return (
    <button
      type="button"
      aria-label={question}
      data-tall={tall || undefined}
      onClick={() => onAsk(question)}
      className={cn(
        'poster-tile group relative flex flex-col items-start overflow-hidden rounded-[26px] text-left outline-none',
        'focus-visible:ring-ring/85 focus-visible:ring-3 focus-visible:ring-offset-2',
        wide && 'col-span-2',
        // A low tile over the whole width: its words in the middle.
        wide && at > 0 && 'justify-center',
        at === 0
          ? 'text-[clamp(27px,9.6cqw,35px)] md:data-tall:text-[52px]'
          : 'text-[clamp(21px,7.4cqw,27px)] md:text-[32px]',
      )}
      style={
        {
          '--nth': at,
          '--lean': at % 2 ? '5deg' : '-5deg',
          // Where the words end: a drawing keeps under them.
          '--words': `calc(${MOSAIC_EDGE.y}px + ${label.split('\n').length} * 0.98em)`,
          padding: `${MOSAIC_EDGE.y}px ${MOSAIC_EDGE.x}px`,
          background: `var(--poster-${tone})`,
          color:
            tone === 'yellow'
              ? 'var(--poster-ink)'
              : 'var(--poster-foreground)',
        } as CSSProperties
      }
    >
      <span
        aria-hidden
        className="font-figure relative z-1 leading-[0.98] tracking-[-0.012em] whitespace-pre-line"
      >
        {label}
      </span>
      <span
        // Drawn anew, at once, when its turn comes.
        key={drawn}
        aria-hidden
        // Its parts are sized by the tile (`cqh`).
        className="absolute inset-0 [container-type:size]"
        style={drawn > 0 ? ({ '--wait': '0s' } as CSSProperties) : undefined}
      >
        <Drawing of={drawing} wide={wide} />
      </span>
    </button>
  )
}
