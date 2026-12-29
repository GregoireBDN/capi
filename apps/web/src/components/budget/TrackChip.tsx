import { cn } from '@capi/ui/lib/utils'
import { LoaderCircleIcon, PinIcon } from 'lucide-react'

/**
 * « A · Pastille « Suivi » » (the owner's sheet header, 2026-12-15): one
 * word says whether the budget is followed during the month: « Suivre »
 * outlined, « Suivi » in the action colour. Beside the month's figure, not in
 * the panel's bar: only ‹, the title and ✕ are there (#1707).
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
        'touch-hitbox relative inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full border-[1.5px] pr-3 pl-2.5',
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
      <span className="cap-trim">{on ? 'Suivi' : 'Suivre'}</span>
    </button>
  )
}
