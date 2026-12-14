import { Card, CardContent, cn, IconDisc } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { formatDayMonth } from './format'
import { unfollowedQuery } from './queries'
import { NO_CATEGORY } from '#/components/categories'
import { SECTION_COLORS } from './SectionTiles'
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
export function UnfollowedSection({ today }: { today: string }) {
  const list = useQuery(unfollowedQuery)
  const [open, setOpen] = useState<UnfollowedExpenseDto | null>(null)
  const expenses = list.data ?? []
  if (expenses.length === 0 && open === null) return null
  const color = SECTION_COLORS.subscription
  return (
    <section aria-labelledby="unfollowed-title">
      <Card size="sm">
        <CardContent className="space-y-2">
          <div className="flex min-h-11 items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
              style={{ backgroundColor: color }}
            >
              ?
            </span>
            <h2
              id="unfollowed-title"
              className="min-w-0 flex-1 font-medium text-balance"
            >
              Catégorie Abonnements, pas suivis
            </h2>
          </div>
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
                  <IconDisc color={color} monogram={expense.name} size="lg" />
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
                          <IconDisc
                            color={
                              expense.looksLike.categoryColor ?? NO_CATEGORY
                            }
                            monogram={expense.looksLike.name}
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
        </CardContent>
      </Card>
      <UnfollowedSheet
        expense={open}
        today={today}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
    </section>
  )
}
