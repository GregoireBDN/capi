import { everyWords } from '@capi/shared/subscription-follow'
import { Button, cn } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarClockIcon } from 'lucide-react'
import { toast } from '#/lib/toast'
import type { TransactionDto } from '#/api/types.gen'
import { withModule } from '#/lib/modules'
import { formatCalendarDate } from '@capi/shared/money'
import {
  declarePrepaid,
  recurringErrorMessage,
  undoablePrepaidToast,
} from './queries'

/** « Payé chaque année ? », the question the row asks (#439). */
function prepaidSuggestionText(item: TransactionDto): string | null {
  const suggestion = item.prepaidSuggestion
  if (!suggestion) return null
  return `Payé ${everyWords(suggestion.termMonths)} ?`
}

/**
 * The question as a pill beside the amount (#439): on a phone the calendar
 * key says it (its label and title), line 2 holding the amount there (#684).
 */
function PrepaidSuggestionPill({ item }: { item: TransactionDto }) {
  return (
    <span className="text-foreground bg-glass-fill rounded-full px-1.5 text-[0.62rem] font-medium whitespace-nowrap @max-[360px]:hidden">
      {prepaidSuggestionText(item)}
    </span>
  )
}

/** `PrepaidSuggestionPill` while the subscriptions module is on (#984). */
export const PrepaidSuggestionPillIfOn = withModule(
  'subscriptions',
  PrepaidSuggestionPill,
)

/** Why the row asks it. */
function prepaidSuggestionReason(item: TransactionDto): string {
  const suggestion = item.prepaidSuggestion!
  return suggestion.earlierOn
    ? `Déjà payé le ${formatCalendarDate(suggestion.earlierOn)} : un abonnement payé ${everyWords(suggestion.termMonths)} ? Compté dans son mois, hors des moyennes.`
    : `Un abonnement payé ${everyWords(suggestion.termMonths)} ? Compté dans son mois, hors des moyennes, son renouvellement rappelé.`
}

/**
 * The answer to « Payé chaque année ? » on a large debit of « À revoir »
 * (#439): one tap declares it prepaid for the suggested term (#314), the
 * toast offers « Annuler ». « Valider » keeps it an ordinary expense.
 */
function PrepaidSuggestionButton({
  item,
  name,
  className,
}: {
  item: TransactionDto
  name: string
  className?: string
}) {
  const queryClient = useQueryClient()
  const declare = useMutation({
    mutationFn: () =>
      declarePrepaid({
        transactionId: item.id,
        termMonths: item.prepaidSuggestion!.termMonths,
      }),
    onSuccess: (declaration) => undoablePrepaidToast(queryClient, declaration),
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
  if (!item.prepaidSuggestion) return null
  return (
    <Button
      size="sm"
      variant="secondary"
      outline
      iconStart={<CalendarClockIcon />}
      aria-label={`${prepaidSuggestionText(item)} ${name}`}
      title={prepaidSuggestionReason(item)}
      className={cn('size-8 p-0', className)}
      loading={declare.isPending}
      onClick={() => declare.mutate()}
    />
  )
}

/** `PrepaidSuggestionButton` while the subscriptions module is on (#982), for the core screens. */
export const PrepaidSuggestionButtonIfOn = withModule(
  'subscriptions',
  PrepaidSuggestionButton,
)
