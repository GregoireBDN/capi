import { SplitBar } from '@capi/ui'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { TransactionSummaryDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'

interface TransactionSummaryProps {
  total: number
  reviewing: boolean
  /** False where money in and out say nothing: « À revoir », transfers. */
  figures: boolean
  /** Undefined while it is read: the card keeps its height. */
  summary: TransactionSummaryDto | undefined
}

/**
 * Over the list (the owner, 2026-12-29: « 110 opérations » alone was sad):
 * what came in and went out of what it lists, transfers between the user's
 * own accounts left out, one bar, then the count.
 */
export function TransactionSummary({
  total,
  reviewing,
  figures,
  summary,
}: TransactionSummaryProps) {
  const incoming = summary?.incomeCents ?? 0
  const outgoing = summary ? Math.abs(summary.expenseCents) : 0
  return (
    <div
      data-slot="transaction-summary"
      className="card-surface rounded-card @container space-y-2 px-4 py-3"
    >
      {figures && (
        <>
          {/* A figure too wide for half a phone takes its own line. */}
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <Figure
              icon={<ArrowDownIcon />}
              label="Entrées"
              value={summary && formatSignedWholeEuros(incoming)}
              className="text-primary"
            />
            <Figure
              icon={<ArrowUpIcon />}
              label="Sorties"
              value={summary && formatWholeEuros(outgoing)}
              className="ml-auto items-end"
            />
          </div>
          <SplitBar
            size="lg"
            total={1}
            parts={[
              { key: 'in', value: incoming, color: 'var(--primary)' },
              {
                key: 'out',
                value: outgoing,
                color: 'var(--primary)',
                fill: 'pale',
              },
            ]}
          />
        </>
      )}
      <p
        className="text-muted-foreground text-center text-sm font-medium"
        aria-live="polite"
      >
        {reviewing
          ? plural(total, 'opération à revoir', 'opérations à revoir')
          : plural(total, 'opération')}
      </p>
    </div>
  )
}

function Figure({
  icon,
  label,
  value,
  className,
}: {
  icon: ReactNode
  label: string
  value: string | undefined
  className: string
}) {
  return (
    <dl className={`flex flex-col ${className}`}>
      <dt className="text-muted-foreground flex items-center gap-1 text-xs font-medium [&>svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="font-figure text-[28px] whitespace-nowrap @[280px]:text-[34px]">
        {value ?? ' '}
      </dd>
    </dl>
  )
}
