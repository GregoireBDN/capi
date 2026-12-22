import { Alert, AlertTitle } from '@capi/ui'
import { CircleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** The summary of step 3: what will be created, one line per fact. */
export function Recap({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="card-surface rounded-card space-y-1 py-1 text-sm">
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
