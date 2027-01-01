import { IconDisc } from '@capi/ui'
import type { ReactNode } from 'react'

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
