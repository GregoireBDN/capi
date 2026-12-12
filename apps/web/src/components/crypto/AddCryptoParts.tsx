import { Alert, AlertTitle, cn } from '@capi/ui'
import { ChevronRightIcon, CircleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** One choice of a list: a tap moves on, or « Suivant » once chosen. */
export function ChoiceTile({
  icon,
  label,
  description,
  selected = false,
  onSelect,
}: {
  icon?: ReactNode
  label: string
  description?: string
  /** The choice made before (shown again after a step back). */
  selected?: boolean
  onSelect: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={cn(
          'hover:bg-muted/60 focus-visible:ring-ring flex min-h-14 w-full items-center gap-3 rounded-control glass-well px-3 py-2.5 text-left outline-none focus-visible:ring-2',
          selected &&
            'ring-primary ring-2 bg-[color-mix(in_srgb,var(--primary)_8%,var(--popover))]',
        )}
      >
        {icon && (
          <span
            aria-hidden
            className={cn(
              'bg-muted text-muted-foreground flex size-[32px] shrink-0 items-center justify-center rounded-full [&_svg]:size-[16px]',
              selected && 'bg-primary/15 text-primary',
            )}
          >
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{label}</span>
          {description && (
            <span className="text-muted-foreground block text-sm">
              {description}
            </span>
          )}
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            'size-4 shrink-0',
            selected ? 'text-primary' : 'text-muted-foreground',
          )}
        />
      </button>
    </li>
  )
}

/** The summary of step 3: what will be created, one line per fact. */
export function Recap({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="bg-muted/40 rounded-control space-y-1 py-1 text-sm">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2"
        >
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="ml-auto min-w-0 text-right font-medium break-words">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** An error of the exchange steps, above the file or the summary. */
export function ErrorAlert({ message }: { message?: string }) {
  if (!message) return null
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{message}</AlertTitle>
    </Alert>
  )
}
