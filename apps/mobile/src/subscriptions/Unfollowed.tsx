import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BandCard } from './BandCard'
import { UnfollowedRow } from './ItemRows'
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
  const theme = useTheme()
  if (expenses.length === 0) return null
  const section = SECTIONS.unfollowed
  return (
    <BandCard
      section={section}
      hint="Reviennent chaque mois"
      end={String(expenses.length)}
      spoken={`${section.title} : ${expenses.length}`}
    >
      {expenses.map((expense) => (
        <UnfollowedRow
          key={expense.transactionId}
          name={expense.name}
          color={theme[section.tone]}
          looksLike={expense.looksLike?.name ?? null}
          amount={formatCents(expense.amountCents)}
          day={formatDayMonth(expense.bookingDate, today)}
          onPress={() => onOpen(expense)}
        />
      ))}
    </BandCard>
  )
}
