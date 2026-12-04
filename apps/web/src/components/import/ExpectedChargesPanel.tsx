import { Card, CardContent, cn } from '@capi/ui'
import {
  BanIcon,
  CalendarCheckIcon,
  ClockIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  Trash2Icon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type {
  ExpectedDecision,
  ImportPreviewDto,
  ManualExpenseMatchDto,
} from '#/api'
import { formatCents } from '#/lib/money'
import { formatDate } from './format'

const DECISIONS: {
  action: ExpectedDecision
  icon: LucideIcon
  label: string
  tone: string
}[] = [
  {
    action: 'end',
    icon: BanIcon,
    label: 'Résilier',
    tone: 'border-destructive bg-destructive/10 text-destructive',
  },
  {
    action: 'keep',
    icon: ClockIcon,
    label: 'Plus tard',
    tone: 'border-primary bg-primary/10 text-primary',
  },
  {
    action: 'delete',
    icon: Trash2Icon,
    label: 'Supprimer',
    tone: 'border-muted-foreground/60 bg-muted text-foreground',
  },
]

/**
 * The subscriptions' charges Capi created ahead (#661, « Prévu ») against
 * the file: the ones its rows replace (a new price said with both amounts)
 * and the ones it should have but does not (« résilié ? »: cancel the
 * subscription, keep the charge for later, or delete it). Nothing changes
 * before « Valider l'import ».
 */
export function ExpectedChargesPanel({
  preview,
  decisions,
  onDecide,
}: {
  preview: ImportPreviewDto
  decisions: Record<string, ExpectedDecision | undefined>
  onDecide: (transactionId: string, action: ExpectedDecision) => void
}) {
  const id = useId()
  const matched = preview.rows.flatMap((row) =>
    row.manualMatch?.expected
      ? [{ row, charge: row.manualMatch as ManualExpenseMatchDto }]
      : [],
  )
  const missing = preview.missingExpected
  if (matched.length === 0 && missing.length === 0) return null
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h3 id={id} className="flex items-center gap-2 font-semibold">
        <CalendarCheckIcon className="text-chart-2 size-5" aria-hidden />
        Prélèvements prévus
      </h3>
      {missing.length > 0 && (
        <ul className="space-y-2">
          {missing.map((charge) => (
            <MissingCard
              key={charge.id}
              charge={charge}
              value={decisions[charge.id] ?? 'keep'}
              onChange={(action) => onDecide(charge.id, action)}
            />
          ))}
        </ul>
      )}
      {matched.length > 0 && (
        <Card size="sm" className="py-0">
          <ul>
            {matched.map(({ row, charge }) => {
              const changed = row.amountCents !== charge.amountCents
              const up = -row.amountCents > -charge.amountCents
              const Icon = !changed
                ? CalendarCheckIcon
                : up
                  ? TrendingUpIcon
                  : TrendingDownIcon
              return (
                <li
                  key={charge.id}
                  className="flex min-h-11 items-center gap-3 px-3 py-2"
                >
                  <span
                    aria-hidden
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full',
                      changed
                        ? 'bg-warning/15 text-warning-foreground dark:text-warning'
                        : 'bg-success/12 text-success-foreground dark:text-success',
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {charge.expected!.name}
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    <span className="whitespace-nowrap">
                      {formatCents(-row.amountCents)}
                    </span>
                    {changed && (
                      <span className="text-muted-foreground block text-xs whitespace-nowrap line-through">
                        <span className="sr-only">au lieu de </span>
                        {formatCents(-charge.amountCents)}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </section>
  )
}

/** A charge the file covers without it: « résilié ? » and three answers. */
function MissingCard({
  charge,
  value,
  onChange,
}: {
  charge: ManualExpenseMatchDto
  value: ExpectedDecision
  onChange: (action: ExpectedDecision) => void
}) {
  const name = charge.expected!.name
  return (
    <li>
      <Card
        size="sm"
        className="bg-[color-mix(in_oklch,var(--warning)_7%,var(--card))]"
      >
        <CardContent className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="min-w-0 text-sm">
              <span className="font-medium">{name}</span>
              <span className="text-muted-foreground">
                {' '}
                · pas prélevé le {formatDate(charge.expected!.on)} : résilié ?
              </span>
            </p>
            <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
              {formatCents(-charge.amountCents)}
            </span>
          </div>
          <div
            role="group"
            aria-label={`Décision pour ${name}`}
            className="grid grid-cols-3 gap-2"
          >
            {DECISIONS.map(({ action, icon: Icon, label, tone }) => {
              const selected = value === action
              return (
                <button
                  key={action}
                  type="button"
                  aria-pressed={selected}
                  className={cn(
                    'touch-hitbox flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-1 py-1.5 text-xs font-medium transition-colors',
                    'focus-visible:ring-ring/50 outline-none focus-visible:ring-3',
                    selected
                      ? tone
                      : 'border-border text-muted-foreground hover:bg-muted/60',
                  )}
                  onClick={() => onChange(action)}
                >
                  <Icon className="size-4" aria-hidden />
                  <span className="max-w-full truncate">{label}</span>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </li>
  )
}
