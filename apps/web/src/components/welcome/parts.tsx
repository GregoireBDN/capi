import { Button, IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { CheckIcon, RefreshCwIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ROUTES } from '#/lib/routes'

/** A step's title, and a few words under it. */
export function StepTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="space-y-1 text-center">
      <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
        {title}
      </h1>
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
    </div>
  )
}

/** Every step can be left: the dashboard, as it is. */
export function Later() {
  return (
    <Button asChild variant="secondary" ghost size="lg" fullWidth>
      <Link to={ROUTES.dashboard}>Plus tard</Link>
    </Button>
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
