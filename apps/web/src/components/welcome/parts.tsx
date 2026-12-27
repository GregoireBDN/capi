import { Button, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { CheckIcon, RefreshCwIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CapiWordmark } from '#/components/brand'
import { ROUTES } from '#/lib/routes'

/** A step's title, and a few words under it; `big` on the first screen. */
export function StepTitle({
  title,
  note,
  big = false,
}: {
  title: string
  note?: string
  big?: boolean
}) {
  return (
    <div className="space-y-1 text-center">
      <h1
        className={cn(
          'font-heading text-2xl font-semibold tracking-tight text-balance',
          big && 'min-[360px]:text-[1.7rem] sm:text-3xl',
        )}
      >
        {title}
      </h1>
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
    </div>
  )
}

/**
 * The welcome's own bar, in place of the app's header (the owner,
 * 2026-12-27: « sans le header, vraiment juste un onboarding avec la
 * possibilité de skip »): the name and « Passer », which leaves for the
 * dashboard, as it is.
 */
export function WelcomeBar() {
  return (
    <header className="flex min-h-12 items-center justify-between gap-3">
      <CapiWordmark className="h-6" />
      <Button asChild variant="secondary" ghost className="-mr-2.5">
        <Link to={ROUTES.dashboard}>Passer</Link>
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
