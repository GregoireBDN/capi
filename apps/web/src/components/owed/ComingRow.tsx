import { CategoryIcon } from '@capi/ui'
import type { ExpectedRepaymentDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/**
 * Their charges still to come this month, under the talk bar (#1175, the
 * owner's « C · Ligne avec les icônes », 2026-12-17, instead of a hatched
 * part of the bar): their category icons stacked, « À venir », the last day
 * and the names, the sum in green; a tap opens the transfer sheet
 * (#1178). Never counted as owed today (#1028).
 */
export function ComingRow({
  charges,
  onOpen,
}: {
  charges: readonly ExpectedRepaymentDto[]
  onOpen: () => void
}) {
  if (charges.length === 0) return null
  const cents = charges.reduce(
    (sum, item) => sum + item.expectedCents - item.receivedCents,
    0,
  )
  const last = charges
    .map((item) => item.date)
    .sort()
    .at(-1) as string
  const names = charges.map((charge) => charge.name).join(', ')
  return (
    <button
      type="button"
      data-slot="coming-row"
      onClick={onOpen}
      aria-label={`À venir le ${shortDay(last)} : ${names}, ${formatCents(cents)}`}
      className="glass-card rounded-card focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 px-3 py-2 pr-4 text-left outline-none focus-visible:ring-[3px]"
    >
      <span
        aria-hidden
        // Left out on a narrow phone: « À venir » and the sum keep the room.
        className="hidden shrink-0 -space-x-2.5 @[340px]:flex"
      >
        {charges.slice(0, 3).map((charge) => (
          <CategoryIcon
            key={`${charge.recurringItemId}:${charge.month}`}
            icon={charge.categoryIcon ?? undefined}
            color={charge.categoryColor}
            className="ring-card ring-2"
          />
        ))}
      </span>
      <span aria-hidden className="min-w-0 flex-1 text-sm">
        <span className="block truncate font-semibold">À venir</span>
        <span className="text-muted-foreground block truncate text-xs">
          {shortDay(last)} · {names}
        </span>
      </span>
      <span
        aria-hidden
        className={`shrink-0 font-bold whitespace-nowrap tabular-nums ${OWED_TONE}`}
      >
        +{shortCents(cents)}
      </span>
    </button>
  )
}
