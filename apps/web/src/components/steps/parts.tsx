import { Badge, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ArrowRightIcon, CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * A step's title, large and on the left like a poster's, and a few words
 * under it; `centre` under a figure (the reading's ring).
 */
export function StepTitle({
  title,
  note,
  centre = false,
  small = false,
}: {
  title: ReactNode
  note?: string
  centre?: boolean
  /** On one line, over a screen with a lot on it. */
  small?: boolean
}) {
  return (
    <div className={cn('space-y-2', centre && 'text-center')}>
      <h1
        className={cn(
          'font-heading font-semibold tracking-tight text-balance',
          centre
            ? 'text-2xl'
            : small
              ? 'text-[24px] leading-tight min-[360px]:text-[30px]'
              : 'text-[1.6rem] leading-[1.05] min-[360px]:text-[2rem] sm:text-[2.5rem]',
        )}
      >
        {title}
      </h1>
      {note && <p className="text-muted-foreground">{note}</p>}
    </div>
  )
}

/**
 * A white card of choices, one a line (the owner, 2026-12-28: « Lignes
 * blanches », one blue only): what it is in a disc, its name, then what
 * touching it does, an arrow or a tick.
 */
export function PickRows({ children }: { children: ReactNode }) {
  return <div className="card-surface rounded-card p-1.5">{children}</div>
}

export function PickRow({
  leading,
  label,
  trailing,
  pressed,
  soon = false,
  onSelect,
}: {
  leading: ReactNode
  label: string
  trailing: ReactNode
  /** A choice ticked or not; left out for a row that goes on. */
  pressed?: boolean
  /** Not open yet: greyed, it cannot be touched. */
  soon?: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={soon}
      onClick={onSelect}
      className={cn(
        'flex min-h-[44px] w-full min-w-0 items-center gap-2.5 rounded-[0.9rem] px-2 text-left text-[0.8rem] font-semibold',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        'transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none',
        'max-[359px]:gap-2 max-[359px]:px-1 max-[359px]:text-[0.7rem]',
        (pressed === false || soon) && 'text-muted-foreground',
      )}
    >
      {leading}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
    </button>
  )
}

/** The tick at the end of a row to keep or not. */
export function PickTick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-full transition [&_svg]:size-3',
        on
          ? 'bg-primary text-primary-foreground'
          : 'ring-muted-foreground/40 text-transparent ring-2 ring-inset',
      )}
    >
      <CheckIcon strokeWidth={3.5} />
    </span>
  )
}

/**
 * A way as a row: a white card on the blue, its icon, its name on one
 * line, an arrow. The rows of one screen all look the same: the same blue
 * disc, no words under the name (the owner, 2027-01-01). Not there yet
 * (`soon`): on the page, a pale outline of itself, « Bientôt » in the
 * arrow's place.
 */
export function Way({
  icon,
  label,
  soon = false,
  onSelect,
}: {
  icon: ReactNode
  label: string
  soon?: boolean
  onSelect?: () => void
}) {
  return (
    <button
      type="button"
      disabled={soon}
      onClick={onSelect}
      className={cn(
        // Smaller under 360px, so the name and « Bientôt » stay on one line.
        'flex w-full min-w-0 items-center gap-2 px-2 text-left text-[0.75rem] font-semibold whitespace-nowrap min-[360px]:gap-3 min-[360px]:px-3 min-[360px]:text-base',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        'transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none',
        'rounded-card min-h-11 min-[360px]:min-h-[2.75rem]',
        soon ? 'track-surface text-foreground/85' : 'card-surface',
      )}
    >
      <IconDisc
        color={soon ? null : 'var(--primary)'}
        tone={soon ? 'muted' : 'tint'}
        className={cn(soon && 'bg-foreground/15 text-foreground')}
      >
        {icon}
      </IconDisc>
      <span className="cap-trim min-w-0 flex-1">{label}</span>
      {soon ? (
        <Badge
          variant="secondary"
          className="bg-foreground/15 text-foreground -mr-1 px-2"
        >
          Bientôt
        </Badge>
      ) : (
        <ArrowRightIcon aria-hidden className="text-muted-foreground size-4" />
      )}
    </button>
  )
}
