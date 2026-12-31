import { ItemRow } from '@capi/ui'
import { SubscriptionMark } from './SubscriptionMark'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import { unfollowedQuery } from './queries'
import { ofAccount } from './AccountFilter'
import { FoldGroup } from './SectionCards'
import { SECTIONS } from './sections'
import { UnfollowedSheet } from './UnfollowedSheet'

/**
 * « Pas suivis » (#784, #1772): expenses that come back, whatever their
 * category, whose series Capi does not follow (two charges, or a series
 * the detector cannot see). A row opens its sheet (#938, the owner's « A ·
 * La réponse d'abord »): no button on the row, whose ✓ / ✕ read as « OK,
 * vu »; the followed subscription it looks like follows its day
 * (« Musicly ? »). Hidden when there are none.
 */
export function UnfollowedSection({
  today,
  accountId,
}: {
  today: string
  /** Only this account's (#1277). */
  accountId?: string
}) {
  const list = useQuery(unfollowedQuery)
  const [open, setOpen] = useState<UnfollowedExpenseDto | null>(null)
  const expenses = ofAccount(list.data ?? [], accountId)
  if (expenses.length === 0 && open === null) return null
  const color = SECTIONS.unfollowed.color
  return (
    <FoldGroup id="unfollowed-title" title={SECTIONS.unfollowed.title}>
      <ul aria-label="Pas suivis">
        {expenses.map((expense) => (
          <li key={expense.transactionId}>
            <ItemRow
              onClick={() => setOpen(expense)}
              className="px-2.5"
              leading={<SubscriptionMark color={color} name={expense.name} />}
              title={expense.name}
              wrapTitle
              subtitle={
                <span>
                  {formatDayMonth(expense.bookingDate, today)}
                  {expense.looksLike && ` · ${expense.looksLike.name} ?`}
                </span>
              }
              amount={formatCents(expense.amountCents)}
            />
          </li>
        ))}
      </ul>
      <UnfollowedSheet
        expense={open}
        today={today}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
    </FoldGroup>
  )
}
