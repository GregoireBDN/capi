import {
  barAt,
  firstShownBar,
  YEAR_BAR_TINT,
} from '@capi/shared/statement-year'
import type { YearBar } from '@capi/shared/statement-year'
import { useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { paleBlue } from './pale-blue'

/** A bar's height: a foot always seen, then its share. */
const BAR = { foot: 8, grows: 100 }

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }

/**
 * The year on the card of Relevés (the owner's « L'année dans la carte »,
 * #1650): a bar per month, as tall as it has operations. A finger or the
 * mouse along them names the month and its count, which stay.
 */
export function YearBars({ bars }: { bars: readonly YearBar[] }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const shown = Math.min(chosen ?? firstShownBar(bars), bars.length - 1)
  const { name, count } = bars[shown]
  /** The bubble slides with its bar and never leaves the card. */
  const along = `${(shown / Math.max(1, bars.length - 1)) * 100}%`
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    setChosen(barAt(event.clientX - box.left, box.width, bars.length))
  }
  const press = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    setChosen(Math.min(bars.length - 1, Math.max(0, shown + step)))
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Opérations par mois"
      aria-valuemin={1}
      aria-valuemax={bars.length}
      aria-valuenow={shown + 1}
      aria-valuetext={`${name}, ${count}`}
      onKeyDown={press}
      onPointerDown={touch}
      onPointerMove={touch}
      className="focus-visible:ring-ring/50 mt-3 md:mt-0 md:max-w-[34rem] md:flex-1 touch-pan-y rounded-t-[12px] outline-none select-none focus-visible:ring-[3px]"
    >
      <div className="relative h-[44px]">
        <span
          className="bg-card absolute top-0 flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[16px] whitespace-nowrap shadow-[0_2px_10px_-3px_#0f172a40] transition-[left,translate] duration-150 motion-reduce:transition-none"
          style={{ left: along, translate: `-${along}` }}
        >
          <span className="font-semibold">{name}</span>
          <span className="text-muted-foreground">{count}</span>
        </span>
      </div>
      <div
        className="flex items-end gap-1.5"
        style={{ height: BAR.foot + BAR.grows }}
      >
        {bars.map(({ month, share }, index) => (
          <span
            key={month}
            className="flex-1 rounded-t-[9px] transition-colors duration-150 motion-reduce:transition-none"
            style={{
              height: BAR.foot + share * BAR.grows,
              background:
                index === shown ? 'var(--primary)' : paleBlue(YEAR_BAR_TINT),
            }}
          />
        ))}
      </div>
    </div>
  )
}
