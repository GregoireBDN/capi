import { cn } from '@capi/ui'
import { SubscriptionMark } from './SubscriptionMark'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import { unfollowedQuery } from './queries'
import { NO_CATEGORY } from '#/components/categories'
import { ofAccount } from './AccountFilter'
import { BandCard, BandCount } from './BandCard'
import { SECTIONS } from './sections'
import { lookAlikeTint } from './look-alike'
import { UnfollowedSheet } from './UnfollowedSheet'

/**
 * « Catégorie Abonnements, pas suivis » (#784): expenses filed under
 * Abonnements whose series Capi does not follow (one charge, or a series
 * the detector cannot see). A row opens its sheet (#938, the owner's « A ·
 * La réponse d'abord »): no button on the row, whose ✓ / ✕ read as « OK,
 * vu »; the followed subscription it looks like shows as a chip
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
    <BandCard
      id="unfollowed-title"
      section={SECTIONS.unfollowed}
      hint="Classés Abonnements, pas suivis"
      end={<BandCount value={expenses.length} label="pas suivis" />}
    >
      <div className="px-1.5 pb-1.5">
        <ul aria-label="Pas suivis" className="space-y-1">
          {expenses.map((expense) => (
            <li key={expense.transactionId}>
              <button
                type="button"
                onClick={() => setOpen(expense)}
                className={cn(
                  'hover:bg-muted/60 flex min-h-11 w-full items-center gap-3 rounded-xl px-1 py-1 text-left transition-colors',
                  'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
                )}
              >
                <SubscriptionMark color={color} name={expense.name} size="lg" />
                <span className="min-w-0 flex-1">
                  {/* The name gives way to the hint (« Musicly ? »). */}
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {expense.name}
                    </span>
                    {expense.looksLike && (
                      <span
                        className="text-foreground flex max-w-[70%] shrink-0 items-center gap-1 rounded-full py-px ps-px pe-2 text-xs"
                        style={{
                          background: lookAlikeTint(expense.looksLike),
                        }}
                      >
                        <SubscriptionMark
                          color={expense.looksLike.categoryColor ?? NO_CATEGORY}
                          name={expense.looksLike.name}
                          size="sm"
                        />
                        <span className="truncate">
                          {expense.looksLike.name} ?
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs tabular-nums">
                    {formatCents(expense.amountCents)} ·{' '}
                    {formatDayMonth(expense.bookingDate, today)}
                  </span>
                </span>
                <ChevronRightIcon
                  aria-hidden
                  className="text-muted-foreground size-4 shrink-0"
                />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <UnfollowedSheet
        expense={open}
        today={today}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
    </BandCard>
  )
}
