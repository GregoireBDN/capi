import { Button, Sheet, SheetBar, SheetContent, useIsMobile } from '@capi/ui'
import { SubscriptionMark } from './SubscriptionMark'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { RecurringStatus, UnfollowedExpenseDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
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
import { NO_CATEGORY } from '#/components/categories'
import { lookAlikeTint } from './look-alike'

/**
 * An unfollowed « Abonnements » charge, opened (#938, the owner's « A · La
 * réponse d'abord »): its amount, day and account; the followed
 * subscription it probably is, with « C'est … » first; then « Suivre comme
 * nouveau » and « Pas un abonnement »; its full bank label last. Every
 * choice's toast offers « Annuler ».
 */
export function UnfollowedSheet({
  expense,
  today,
  onOpenChange,
}: {
  expense: UnfollowedExpenseDto | null
  today: string
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={expense !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {expense && (
          <UnfollowedContent
            key={expense.transactionId}
            expense={expense}
            today={today}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function UnfollowedContent({
  expense,
  today,
  onClose,
}: {
  expense: UnfollowedExpenseDto
  today: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const lookAlike = expense.looksLike
  // The charges of its series at its price: the cut label comes back alike.
  const sameCharges = expense.occurrences
    .filter((o) => o.amountCents === expense.amountCents)
    .map((o) => o.transactionId)
  const charges = sameCharges.includes(expense.transactionId)
    ? sameCharges
    : [expense.transactionId, ...sameCharges]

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
  const pending = follow.isPending || attach.isPending

  return (
    <>
      <SheetBar title={expense.name} />
      <FormSheetBody>
        <div>
          <p className="text-3xl font-bold tracking-tight tabular-nums">
            {formatCents(expense.amountCents)}
          </p>
          <p className="text-muted-foreground text-sm">
            {formatDayMonth(expense.bookingDate, today)} · {expense.accountName}
          </p>
        </div>

        {lookAlike && (
          <div
            className="space-y-3 rounded-2xl p-3"
            style={{ background: lookAlikeTint(lookAlike) }}
          >
            <div className="flex min-h-11 items-center gap-3">
              <SubscriptionMark
                color={lookAlike.categoryColor ?? NO_CATEGORY}
                name={lookAlike.name}
                size="lg"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {lookAlike.name}
                </span>
                <span className="text-muted-foreground block text-sm tabular-nums">
                  {formatCents(lookAlike.amountCents)} · le{' '}
                  {lookAlike.day === 1 ? '1er' : lookAlike.day} du mois
                </span>
              </span>
            </div>
            <Button
              type="button"
              className="w-full"
              disabled={pending}
              loading={attach.isPending}
              onClick={() => attach.mutate(lookAlike.id)}
            >
              C’est {lookAlike.name}
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <Button
            type="button"
            variant={lookAlike ? 'secondary' : undefined}
            className="w-full"
            disabled={pending}
            loading={follow.isPending && follow.variables}
            onClick={() => follow.mutate(true)}
          >
            {lookAlike ? 'Suivre comme nouveau' : 'Suivre chaque mois'}
          </Button>
          <Button
            type="button"
            ghost
            variant="secondary"
            className="w-full"
            disabled={pending}
            loading={follow.isPending && !follow.variables}
            onClick={() => follow.mutate(false)}
          >
            Pas un abonnement
          </Button>
        </div>

        {expense.occurrences.length > 1 && (
          <ul
            aria-label="Même libellé"
            className="flex flex-wrap gap-1.5 text-xs tabular-nums"
          >
            {expense.occurrences.map((o) => (
              <li
                key={o.transactionId}
                className="bg-muted text-muted-foreground rounded-full px-2.5 py-1"
              >
                {formatDayMonth(o.date, today)} · {formatCents(o.amountCents)}
              </li>
            ))}
          </ul>
        )}

        <p className="card-surface rounded-card px-3 py-2.5 font-mono text-xs break-all">
          {expense.rawLabel}
        </p>
      </FormSheetBody>
    </>
  )

  /** Back to no item (it was made here), or to its status before. */
  function undoFollow(id: string, previous: RecurringStatus | null) {
    return previous === null
      ? removeRecurringItem(id)
      : updateRecurringItem(id, { status: previous })
  }
}
