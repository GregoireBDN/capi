import { Button, Card, CardContent } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { formatDayMonth } from './format'
import {
  afterRecurringChanged,
  followTransaction,
  recurringErrorMessage,
  unfollowedQuery,
} from './queries'
import { Monogram } from './RecurringAvatar'
import { SECTION_COLORS } from './SectionTiles'

/**
 * « Catégorie Abonnements, pas suivis » (#784, the owner's « A + B »):
 * expenses filed under Abonnements whose series Capi does not follow (one
 * charge, or a series the detector cannot see), one row each with ✓
 * (followed every month, in « Abonnements » at once) and ✕ (never offered
 * again). Hidden when there are none.
 */
export function UnfollowedSection({ today }: { today: string }) {
  const queryClient = useQueryClient()
  const list = useQuery(unfollowedQuery)
  const follow = useMutation({
    mutationFn: ({
      expense,
      keep,
    }: {
      expense: UnfollowedExpenseDto
      keep: boolean
    }) =>
      followTransaction({
        transactionId: expense.transactionId,
        cadence: keep ? 'monthly' : null,
      }),
    onSuccess: async ({ item }) => {
      toast.success(
        item.status === 'confirmed'
          ? `${item.name} suivi chaque mois`
          : `${item.name} ignoré`,
      )
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
  const expenses = list.data ?? []
  if (expenses.length === 0) return null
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
              <li
                key={expense.transactionId}
                className="flex min-h-11 items-center gap-2"
              >
                <span className="flex min-w-0 flex-1 items-center gap-3 px-1">
                  <Monogram
                    item={{ name: expense.name, categoryColor: color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {expense.name}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs tabular-nums">
                      {formatCents(expense.amountCents)} ·{' '}
                      {formatDayMonth(expense.bookingDate, today)}
                    </span>
                  </span>
                </span>
                <Button
                  size="default"
                  iconOnly
                  pill
                  variant="secondary"
                  outline
                  disabled={follow.isPending}
                  onClick={() => follow.mutate({ expense, keep: false })}
                  aria-label={`Ne plus proposer ${expense.name}`}
                >
                  <XIcon />
                </Button>
                <Button
                  size="default"
                  iconOnly
                  pill
                  disabled={follow.isPending}
                  onClick={() => follow.mutate({ expense, keep: true })}
                  aria-label={`Suivre ${expense.name} chaque mois`}
                >
                  <CheckIcon />
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
