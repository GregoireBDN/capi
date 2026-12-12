import { Button, Card, CardContent, CategoryIcon } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import {
  receivablesControllerLinkAdvance,
  receivablesControllerUnlinkAdvance,
} from '#/api'
import type {
  ExpectedRepaymentDto,
  LinkAdvanceDto,
  RepaymentSuggestionDto,
} from '#/api/types.gen'
import { unwrap } from '#/lib/queries'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { ContactAvatar } from './ContactAvatar'
import { OWED_TONE } from './DebtArrows'
import { afterOwedChanged, owedErrorMessage, UNDO_TOAST_MS } from './queries'

/** Pays shared charges ahead (#1038). */
export const linkAdvance = (body: LinkAdvanceDto) =>
  unwrap(receivablesControllerLinkAdvance({ body, throwOnError: false }))
/** Unlinks an advance not used by its charge yet. */
export const unlinkAdvance = (id: string) =>
  unwrap(
    receivablesControllerUnlinkAdvance({ path: { id }, throwOnError: false }),
  )

/** What is left to pay ahead on each charge. */
export function advanceItems(charges: readonly ExpectedRepaymentDto[]) {
  return charges.map((charge) => ({
    recurringItemId: charge.recurringItemId,
    month: charge.month,
    amountCents: charge.expectedCents - charge.receivedCents,
  }))
}

/** « 31 déc. » */
function shortDay(date: string): string {
  return formatCalendarDate(date).replace(/\s\d{4}$/, '')
}

/**
 * « À revoir » (#1038, the owner's « C · Proposé tout seul »): money in
 * from someone whose amount is exactly what is left of their shared
 * charges not booked yet. The transfer (face, day, amount), the charges as
 * their category icons with the day they come and « = amount », then
 * « Réglé d'avance » in one tap (undone from its toast) or « Non », which
 * leaves it for later.
 */
export function AdvanceSuggestionCard({
  suggestion,
  onIgnore,
}: {
  suggestion: RepaymentSuggestionDto
  onIgnore: () => void
}) {
  const queryClient = useQueryClient()
  const { charges } = suggestion
  const first = charges.map((c) => c.date).sort()[0]
  const link = useMutation({
    mutationFn: () =>
      linkAdvance({
        transactionId: suggestion.transactionId,
        items: advanceItems(charges),
      }),
    onSuccess: async (result) => {
      await afterOwedChanged(queryClient)
      let undone = false
      toast.success(
        `${formatCents(result.linkedCents)} réglés d’avance par ${suggestion.contactName}`,
        {
          duration: UNDO_TOAST_MS,
          action: {
            label: 'Annuler',
            onClick: () => {
              if (undone) return
              undone = true
              void Promise.all(result.advances.map((a) => unlinkAdvance(a.id)))
                .then(() => afterOwedChanged(queryClient))
                .catch((error: unknown) => toast.error(owedErrorMessage(error)))
            },
          },
        },
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <Card size="sm">
      <CardContent className="space-y-3 text-sm">
        <div className="flex items-center gap-3">
          <ContactAvatar name={suggestion.contactName} />
          <span className="min-w-0 flex-1">
            <span className="block font-medium break-normal">
              {suggestion.label}
            </span>
            <span className="text-muted-foreground text-xs whitespace-nowrap">
              {formatCalendarDate(suggestion.bookingDate)}
            </span>
          </span>
          <span className={`font-semibold tabular-nums ${OWED_TONE}`}>
            +{formatCents(suggestion.amountCents)}
          </span>
        </div>
        <div
          className="bg-glass-fill flex items-center gap-2 rounded-xl p-3"
          aria-label={`Prévu le ${shortDay(first)} : ${charges.map((c) => c.name).join(', ')}`}
        >
          <span aria-hidden className="flex -space-x-1.5">
            {charges.map((charge) => (
              <CategoryIcon
                key={`${charge.recurringItemId}:${charge.month}`}
                icon={charge.categoryIcon ?? undefined}
                color={charge.categoryColor}
              />
            ))}
          </span>
          <span className="flex-1 whitespace-nowrap">
            {shortDay(first)}
          </span>
          <span className="font-semibold whitespace-nowrap tabular-nums">
            {formatCents(suggestion.amountCents)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            className="min-w-0 flex-1 whitespace-nowrap"
            iconStart={<CheckIcon />}
            loading={link.isPending}
            onClick={() => link.mutate()}
          >
            Réglé d’avance
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="shrink-0"
            onClick={onIgnore}
          >
            Non
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
