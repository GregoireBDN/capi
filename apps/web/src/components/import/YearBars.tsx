import {
  barAt,
  firstShownBar,
  YEAR_BAR_TINT,
} from '@capi/shared/statement-year'
import type { YearBar } from '@capi/shared/statement-year'
import type { KeyboardEvent, PointerEvent } from 'react'
import { paleBlue } from './pale-blue'

/** A bar's height: a foot always seen, then its share. */
const BAR = { foot: 8, grows: 100 }

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }

/**
 * The year on the card of Relevés (the owner's « L'année dans la carte »,
 * #1650): a bar per month, as tall as it has operations. The card's big figure
 * follows the finger or the mouse along them (« Le grand chiffre change »).
 */
export function YearBars({
  bars,
  chosen,
  onChoose,
  onLetGo,
}: {
  bars: readonly YearBar[]
  /** The month touched, null at rest. */
  chosen: number | null
  onChoose: (index: number) => void
  onLetGo: () => void
}) {
  const shown = Math.min(chosen ?? firstShownBar(bars), bars.length - 1)
  const { operations, words } = bars[shown]
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    onChoose(barAt(event.clientX - box.left, box.width, bars.length))
  }
  const press = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    onChoose(Math.min(bars.length - 1, Math.max(0, shown + step)))
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Opérations par mois"
      aria-valuemin={1}
      aria-valuemax={bars.length}
      aria-valuenow={shown + 1}
      aria-valuetext={`${operations} ${words}`}
      onKeyDown={press}
      onPointerDown={touch}
      onPointerMove={touch}
      onPointerLeave={onLetGo}
      onPointerCancel={onLetGo}
      onBlur={onLetGo}
      className="focus-visible:ring-ring/50 mt-7 md:mt-0 md:max-w-[34rem] md:flex-1 touch-pan-y rounded-t-[12px] outline-none select-none focus-visible:ring-[3px]"
    >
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
