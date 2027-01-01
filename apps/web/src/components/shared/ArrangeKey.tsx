import { cn } from '@capi/ui'
import { ArrowUpDownIcon, CheckIcon } from 'lucide-react'
import { useState } from 'react'
import type { ComponentProps } from 'react'
import { useHold } from './sortable'

/**
 * The small round key by a list's title that starts putting its rows in
 * order (two arrows), then ends it (a check on the action colour): the
 * owner's « Une touche près du titre », 2027-01-01, in place of a grip on
 * every row.
 */
export function ArrangeKey({
  on,
  onChange,
}: {
  on: boolean
  onChange: (on: boolean) => void
}) {
  const label = on ? 'Terminer' : 'Changer l’ordre'
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={cn(
        'focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative grid size-[1.7rem] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] [&_svg]:size-[0.85rem]',
        on ? 'key-primary' : 'card-surface text-primary',
      )}
    >
      {on ? (
        <CheckIcon aria-hidden strokeWidth={2.8} />
      ) : (
        <ArrowUpDownIcon aria-hidden />
      )}
    </button>
  )
}

/**
 * On a row being put in order: it trembles as the icons of a phone's home
 * screen (`arrange-wiggle` turns `rotate`, so a drag's `transform` stays),
 * less on a wide row. `TREMBLING_ODD` on every other row, which leans the
 * other way; `animate-none` on the one held.
 */
export const TREMBLING =
  'animate-[arrange-wiggle_0.14s_ease-in-out_infinite_alternate] motion-reduce:animate-none md:[--wiggle:0.12deg]'
export const TREMBLING_ODD = '[animation-direction:alternate-reverse]'

/**
 * Over a whole row being put in order (the row is `relative`): what is
 * dragged, or moved with ↑ ↓, in place of a grip. Nothing under it takes a
 * tap meanwhile.
 */
export function MoveCover({
  label,
  lifted,
  className,
  ...handle
}: { label: string; lifted: boolean } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      {...handle}
      className={cn(
        'focus-visible:ring-ring/50 absolute inset-0 z-[1] touch-none rounded-[inherit] outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-[3px]',
        lifted ? 'cursor-grabbing' : 'cursor-grab',
        className,
      )}
    />
  )
}

/**
 * A list put in order with no grip: `arranging`, turned on by its
 * `ArrangeLine` or by a pointer held on the list (`hold` on the list,
 * `held()` in a row's click, true for the click that ends the hold).
 */
export function useArrange() {
  const [arranging, setArranging] = useState(false)
  const hold = useHold(() => setArranging(true))
  return {
    arranging,
    setArranging,
    hold: arranging ? {} : hold.handlers,
    held: hold.held,
  }
}

/** The `ArrangeKey` at the end of a line above a list with no title. */
export function ArrangeLine({
  id,
  on,
  onChange,
}: {
  /** Of the words a screen reader hears on a row being moved. */
  id?: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <div className="flex justify-end px-1">
      <p id={id} className="sr-only">
        Glissez une ligne pour changer l’ordre, ou flèches haut et bas.
      </p>
      <ArrangeKey on={on} onChange={onChange} />
    </div>
  )
}
