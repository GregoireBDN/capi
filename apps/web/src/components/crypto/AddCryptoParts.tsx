import { Alert, AlertTitle, IconDisc } from '@capi/ui'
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

/** A fact under the summary's subject: an icon, its name, its value. */
export interface SummaryFact {
  icon: ReactNode
  label: string
  value: ReactNode
}

/**
 * The summary as cards (#1282): the subject on its own card (a large disc
 * in its colour, what it is in small, its name in large), then one card per
 * fact, and a short warning when something will not work yet.
 */
export function SummaryCards({
  kind,
  name,
  icon,
  color,
  facts = [],
  warning,
}: {
  /** What the subject is (« Wallet », « Plateforme »). */
  kind: string
  name: string
  icon: ReactNode
  color: string
  facts?: readonly SummaryFact[]
  warning?: string
}) {
  return (
    <div className="space-y-2.5">
      <div className="card-surface rounded-card bg-card flex min-h-[72px] items-center gap-3.5 px-3.5 py-3">
        <IconDisc size="xl" color={color}>
          {icon}
        </IconDisc>
        <p className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-[13px] font-medium">
            {kind}
          </span>
          <span className="block text-[20px] leading-tight font-bold break-words">
            {name}
          </span>
        </p>
      </div>
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="card-surface rounded-card bg-card flex min-h-[60px] items-center gap-3 px-3.5 py-2.5"
        >
          <IconDisc size="lg" color={color} tone="tint">
            {fact.icon}
          </IconDisc>
          <p className="min-w-0 flex-1">
            <span className="block text-[16px] leading-tight font-semibold">
              {fact.label}
            </span>
            <span className="text-muted-foreground block text-[13px]">
              {fact.value}
            </span>
          </p>
        </div>
      ))}
      {warning && (
        <p className="text-warning-foreground dark:text-warning px-1 text-sm font-medium">
          {warning}
        </p>
      )}
    </div>
  )
}
