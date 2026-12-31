import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { UnfollowedRow } from './ItemRows'
import { FoldGroup } from './SectionCards'
import { SECTIONS } from './sections'

/**
 * « Pas suivis » (#784, #1772): expenses that come back, whatever their
 * category, whose series Capi does not follow (two charges, or a series the detector cannot see). A row
 * opens its panel (#938): the answer is given there, never on the row.
 */
export function Unfollowed({
  expenses,
  today,
  onOpen,
}: {
  expenses: readonly UnfollowedExpenseDto[]
  today: string
  onOpen: (expense: UnfollowedExpenseDto) => void
}) {
  if (expenses.length === 0) return null
  return (
    <FoldGroup title={SECTIONS.unfollowed.title}>
      {expenses.map((expense) => (
        <UnfollowedRow
          key={expense.transactionId}
          name={expense.name}
          looksLike={expense.looksLike?.name ?? null}
          amount={formatCents(expense.amountCents)}
          day={formatDayMonth(expense.bookingDate, today)}
          onPress={() => onOpen(expense)}
        />
      ))}
    </FoldGroup>
  )
}
