import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { RecurringStatus, UnfollowedExpenseDto } from '#/api/types.gen'
import { useWhileOpen } from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import {
  sameCharges,
  unfollowedExplain,
  unfollowedFacts,
} from '@capi/shared/recurring-page'
import { DecisionFrame } from './DecisionSheet'
import {
  afterPrepaidChanged,
  attachCharges,
  detachCharges,
  followTransaction,
  recurringErrorMessage,
  removeRecurringItem,
  UNDO_TOAST_MS,
  updateRecurringItem,
} from './queries'
import { SECTIONS } from './sections'
import { SubscriptionMark } from './SubscriptionMark'

/**
 * An unfollowed « Abonnements » charge, opened (#938), in the shape of every
 * yes or no of the page (#1268): its amount, its day and account, its bank
 * label, then « Ignorer » and « Suivre ». When it looks like a followed
 * subscription, « C'est … » is the answer and « Suivre comme nouveau » the
 * quiet way under it. Every choice's toast offers « Annuler ».
 */
export function UnfollowedSheet({
  expense: opened,
  today,
  onOpenChange,
}: {
  expense: UnfollowedExpenseDto | null
  today: string
  onOpenChange: (open: boolean) => void
}) {
  const expense = useWhileOpen(opened !== null, opened)
  if (!expense) return null
  return (
    <UnfollowedContent
      key={expense.transactionId}
      open={opened !== null}
      expense={expense}
      today={today}
      onOpenChange={onOpenChange}
    />
  )
}

function UnfollowedContent({
  open,
  expense,
  today,
  onOpenChange,
}: {
  open: boolean
  expense: UnfollowedExpenseDto
  today: string
  onOpenChange: (open: boolean) => void
}) {
  const onClose = () => onOpenChange(false)
  const queryClient = useQueryClient()
  const lookAlike = expense.looksLike
  const charges = sameCharges(expense)

  const undoToast = (text: string, undo: () => Promise<unknown>) => {
    let undone = false
    toast.success(text, {
      duration: UNDO_TOAST_MS,
      action: {
        label: 'Annuler',
        onClick: () => {
          if (undone) return
          undone = true
          void undo()
            .then(() => afterPrepaidChanged(queryClient))
            .catch(() => toast.error('Impossible d’annuler la modification.'))
        },
      },
    })
  }

  const follow = useMutation({
    mutationFn: (keep: boolean) =>
      followTransaction({
        transactionId: expense.transactionId,
        cadence: keep ? 'monthly' : null,
      }),
    onSuccess: async ({ item, previousStatus }, keep) => {
      onClose()
      await afterPrepaidChanged(queryClient)
      undoToast(
        keep
          ? `${item.name} suivi chaque mois`
          : `${item.name} : pas un abonnement`,
        () => undoFollow(item.id, previousStatus),
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  const attach = useMutation({
    mutationFn: (id: string) => attachCharges(id, { transactionIds: charges }),
    onSuccess: async ({ item, absorbed }) => {
      onClose()
      await afterPrepaidChanged(queryClient)
      undoToast(`Rangé dans ${item.name}`, () =>
        detachCharges(item.id, { transactionIds: charges, restore: absorbed }),
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  return (
    <DecisionFrame
      open={open}
      onOpenChange={onOpenChange}
      mark={
        <SubscriptionMark
          color={SECTIONS.unfollowed.color}
          name={expense.name}
          size="lg"
        />
      }
      name={expense.name}
      amount={formatCents(expense.amountCents)}
      facts={unfollowedFacts(expense, today)}
      explain={unfollowedExplain(expense)}
      refuse={{
        label: 'Ignorer',
        loading: follow.isPending && !follow.variables,
        onClick: () => follow.mutate(false),
      }}
      confirm={
        lookAlike
          ? {
              label: `C’est ${lookAlike.name}`,
              loading: attach.isPending,
              onClick: () => attach.mutate(lookAlike.id),
            }
          : {
              label: 'Suivre',
              loading: follow.isPending && follow.variables,
              onClick: () => follow.mutate(true),
            }
      }
      more={
        lookAlike
          ? {
              label: 'Suivre comme nouveau',
              loading: follow.isPending && follow.variables,
              onClick: () => follow.mutate(true),
            }
          : undefined
      }
    />
  )

  /** Back to no item (it was made here), or to its status before. */
  function undoFollow(id: string, previous: RecurringStatus | null) {
    return previous === null
      ? removeRecurringItem(id)
      : updateRecurringItem(id, { status: previous })
  }
}
