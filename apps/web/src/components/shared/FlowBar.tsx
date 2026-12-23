import { cn } from '@capi/ui'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'
import { formatWholeEuros } from '@capi/shared/money'

/**
 * One thick bar where money coming in and money going out pull against each
 * other (the owner, 2026-12-12: « les 2 dans la même barre, qui se
 * combattent »): green from the left, orange from the right, each part as
 * wide as its share of the two but never narrower than its amount, which is
 * written in it with its arrow (« C · Barre parlante », 2026-12-14). « Le
 * mois » and « Argent dû » share it (#1177). Inside a `<dl>`.
 */
export function FlowBar({
  inCents,
  outCents,
  inLabel,
  outLabel,
  testId,
}: {
  inCents: number
  outCents: number
  inLabel: string
  outLabel: string
  testId?: string
}) {
  const total = inCents + outCents
  if (total === 0) return null
  return (
    <div
      data-testid={testId}
      className="mt-3 flex h-11 gap-1 text-sm font-bold [&_svg]:size-4 [&_svg]:shrink-0"
    >
      {/* A side at zero stays, as narrow as « ↙ 0 € », so one side alone
          never reads as a bare coloured bar (owner, 2026-12-17). */}
      <FlowPart
        label={inLabel}
        cents={inCents}
        share={inCents / total}
        fill="var(--chart-income)"
      />
      <FlowPart
        label={outLabel}
        cents={outCents}
        share={outCents / total}
        fill="var(--chart-expense)"
        end
      />
    </div>
  )
}

function FlowPart({
  label,
  cents,
  share,
  fill,
  end = false,
}: {
  label: string
  cents: number
  share: number
  fill: string
  /** Money out: from the right, its amount before its arrow. */
  end?: boolean
}) {
  const Icon = end ? ArrowUpRightIcon : ArrowDownLeftIcon
  return (
    <div
      className={cn(
        // Dark ink on both vivid colours, in light and dark.
        'text-card-foreground dark:text-background flex min-w-max items-center gap-1 rounded-full px-3 whitespace-nowrap tabular-nums',
        end && 'flex-row-reverse',
      )}
      style={{ flex: `${share} 1 0%`, backgroundColor: fill }}
    >
      <Icon aria-hidden />
      <dt className="sr-only">{label}</dt>
      <dd>{formatWholeEuros(cents)}</dd>
    </div>
  )
}
