import { cn } from '@capi/ui/lib/utils'
import { LoaderCircleIcon, PinIcon } from 'lucide-react'

/**
 * « A · Pastille « Suivi » » (the owner's sheet header, 2026-12-15): one
 * word says whether the budget is followed during the month: « Suivre »
 * outlined, « Suivi » in the action colour. It replaces the round pin key, which
 * read as the sheets' « valider » key. Under 360px the pin alone, so the
 * name keeps its room.
 */
export function TrackChip({
  on,
  pending,
  onToggle,
}: {
  on: boolean
  pending: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={
        on ? 'Ne plus suivre pendant le mois' : 'Suivre pendant le mois'
      }
      disabled={pending}
      onClick={onToggle}
      className={cn(
        'touch-hitbox relative my-[3px] inline-flex h-[34px] shrink-0 items-center gap-1.5 self-start rounded-full border-[1.5px] pr-3 pl-2.5 max-[359px]:w-[34px] max-[359px]:justify-center max-[359px]:px-0',
        'text-[15px] leading-none font-semibold whitespace-nowrap transition-colors duration-150 disabled:opacity-70',
        on
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-glass-muted-foreground/45 text-glass-muted-foreground',
      )}
    >
      {pending ? (
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
      ) : (
        <PinIcon aria-hidden className="size-4" />
      )}
      <span className="cap-trim max-[359px]:sr-only">
        {on ? 'Suivi' : 'Suivre'}
      </span>
    </button>
  )
}
