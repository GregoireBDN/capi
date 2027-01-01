import { Button, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { CheckIcon, RefreshCwIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CapiWordmark } from '#/components/brand'
import { ROUTES } from '#/lib/routes'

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
 * The welcome's own bar, in place of the app's header (the owner,
 * 2026-12-27: « sans le header, vraiment juste un onboarding avec la
 * possibilité de skip »): the name and « Passer », which leaves for the
 * dashboard, as it is.
 */
export function WelcomeBar({ onSkip }: { onSkip?: () => void }) {
  return (
    <header className="flex min-h-12 items-center justify-between gap-3">
      <CapiWordmark className="h-6" />
      <Button asChild variant="secondary" ghost className="-mr-2.5">
        <Link to={ROUTES.dashboard} onClick={onSkip}>
          Passer
        </Link>
      </Button>
    </header>
  )
}

/**
 * Where one is of the four steps: four dots alone under the screen,
 * centred.
 */
export function WelcomeSteps({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <ol
      aria-label={`Étape ${step} sur 4`}
      className="flex justify-center gap-1.5 pt-4 pb-1"
    >
      {[1, 2, 3, 4].map((dot) => (
        <li
          key={dot}
          aria-hidden
          className={cn(
            'h-1.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none',
            dot === step ? 'bg-primary w-5' : 'track-surface w-1.5',
          )}
        />
      ))}
    </ol>
  )
}

/**
 * One thing Capi found, or is still looking for (its disc turns): a white
 * card of one line.
 */
export function FoundLine({
  done = true,
  children,
}: {
  done?: boolean
  children: ReactNode
}) {
  return (
    <li className="card-surface rounded-card flex min-h-14 items-center gap-3 px-3">
      <IconDisc
        color={done ? 'var(--chart-delta-good)' : 'var(--primary)'}
        tone="tint"
        size="md"
      >
        {done ? (
          <CheckIcon />
        ) : (
          <RefreshCwIcon className="animate-spin motion-reduce:animate-none" />
        )}
      </IconDisc>
      <span className={cn('font-medium', !done && 'text-muted-foreground')}>
        {children}
      </span>
    </li>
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
