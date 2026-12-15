import { cn } from '@capi/ui'
import { formatWholeEuros } from '#/lib/money'
import { formatBudgetAmount, WARNING_THRESHOLD } from './amount'

/**
 * The month's budget as one thick bar that says it (the owner's « A · Barre
 * parlante », 2026-12-15, after the dashboard's « Le mois »): a raised
 * white track, filled from the left as far as what was paid, « 1 108 €
 * payés » written in the fill, the target at the end. Never narrower than
 * its words. Primary while on track, amber from 80 % and once over (#959:
 * no red), with dark ink on amber.
 */
export function BudgetTalkBar({
  spentCents,
  targetCents,
}: {
  spentCents: number
  targetCents: number
}) {
  const ratio = targetCents > 0 ? Math.max(spentCents, 0) / targetCents : 0
  const over = spentCents > targetCents
  const tone = over ? 'over' : ratio >= WARNING_THRESHOLD ? 'warning' : 'ok'
  const share = Math.min(ratio, 1)
  return (
    <div
      role="meter"
      aria-label="Payé sur le budget du mois"
      aria-valuemin={0}
      aria-valuemax={targetCents}
      aria-valuenow={Math.max(spentCents, 0)}
      aria-valuetext={`${formatBudgetAmount(spentCents)} payés sur ${formatBudgetAmount(targetCents)}`}
      data-slot="budget-talk-bar"
      data-tone={tone}
      className="bg-card flex h-11 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
    >
      <span
        aria-hidden
        className={cn(
          'flex min-w-max items-center rounded-2xl px-3',
          tone === 'ok'
            ? 'bg-primary text-primary-foreground'
            : // Dark ink on amber, in light and dark.
              'text-card-foreground dark:text-background',
          'transition-[flex-grow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        )}
        style={{
          flex: `${share} 1 0%`,
          backgroundColor:
            tone === 'over'
              ? 'var(--chart-over)'
              : tone === 'warning'
                ? 'var(--chart-warning)'
                : undefined,
        }}
      >
        {formatWholeEuros(spentCents)} payés
        {/* Full: the target at the end of the fill itself. */}
        {share >= 1 && (
          <span className="ml-auto pl-3 font-semibold opacity-75">
            {formatWholeEuros(targetCents)}
          </span>
        )}
      </span>
      {share < 1 && (
        <span
          aria-hidden
          className="text-muted-foreground flex min-w-max items-center justify-end px-3 font-semibold"
          style={{ flex: `${1 - share} 1 0%` }}
        >
          {formatWholeEuros(targetCents)}
        </span>
      )}
    </div>
  )
}
