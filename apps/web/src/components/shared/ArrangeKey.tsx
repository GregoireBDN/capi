import { cn } from '@capi/ui'
import { ArrowUpDownIcon, CheckIcon } from 'lucide-react'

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
