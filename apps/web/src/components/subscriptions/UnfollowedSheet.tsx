import {
  Button,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BanIcon, CheckIcon, RepeatIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { RecurringStatus, UnfollowedExpenseDto } from '#/api/types.gen'
import {
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
  HalfSheetContent,
  useWhileOpen,
} from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import {
  sameCharges,
  seenDays,
  unfollowedExplain,
} from '@capi/shared/recurring-page'
import { HeroCard } from './HeroCard'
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
 * An unfollowed « Abonnements » charge, opened (#938; the owner's « Carte
 * de couleur », #1268, one design with the app): a card filled with the
 * section's colour, like a subscription's, with its name, account, amount
 * and the days it was charged; then « Suivre chaque mois » and, under it,
 * « Pas un abonnement ». When it looks like a followed subscription,
 * « C'est … » is the main key and « Suivre comme nouveau » goes under it.
 * No sentence, no bank label. Every choice's toast offers « Annuler ».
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

/** The key under the main one, like `FormSheetSave`'s. */
const SECOND_KEY =
  'h-[48px] min-w-max flex-1 rounded-full text-[17px] font-semibold whitespace-nowrap [&_svg]:size-[20px]'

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
  const isMobile = useIsMobile()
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

  const busy = follow.isPending || attach.isPending
  const following = follow.isPending && follow.variables
  const color = SECTIONS.unfollowed.color
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <HalfSheetContent isMobile={isMobile}>
        <SheetBar title="Pas suivi" />
        <SheetDescription className="sr-only">
          {unfollowedExplain(expense)}
        </SheetDescription>
        <FormSheetBody className="pt-1 pb-2">
          <HeroCard color={color}>
            <div className="flex items-center gap-3">
              <SubscriptionMark name={expense.name} color={color} onFill />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold">
                  {expense.name}
                </p>
                <p className="truncate text-[14px]">{expense.accountName}</p>
              </div>
            </div>
            <p className="font-figure text-[38px] leading-none whitespace-nowrap max-[359px]:text-[32px]">
              {formatCents(expense.amountCents)}
            </p>
            <ul
              aria-label="Prélevé"
              className="flex flex-wrap gap-1.5 text-[14px] font-medium tabular-nums"
            >
              {seenDays(expense).map((day) => (
                <li key={day} className="rounded-full bg-white/20 px-2.5 py-1">
                  {formatDayMonth(day, today)}
                </li>
              ))}
            </ul>
          </HeroCard>
        </FormSheetBody>
        <FormSheetFooter>
          <Button
            type="button"
            className={FORM_SHEET_KEY}
            disabled={busy}
            loading={lookAlike ? attach.isPending : following}
            onClick={() =>
              lookAlike ? attach.mutate(lookAlike.id) : follow.mutate(true)
            }
          >
            {lookAlike ? (
              <CheckIcon aria-hidden strokeWidth={2.6} />
            ) : (
              <RepeatIcon aria-hidden strokeWidth={2.6} />
            )}
            <span className="truncate">
              {lookAlike ? `C’est ${lookAlike.name}` : 'Suivre chaque mois'}
            </span>
          </Button>
          <div className="flex flex-wrap gap-x-2 gap-y-1">
            {lookAlike && (
              <Button
                type="button"
                ghost
                variant="secondary"
                className={SECOND_KEY}
                disabled={busy}
                loading={following}
                onClick={() => follow.mutate(true)}
              >
                <RepeatIcon aria-hidden />
                Suivre comme nouveau
              </Button>
            )}
            <Button
              type="button"
              ghost
              variant="secondary"
              className={SECOND_KEY}
              disabled={busy}
              loading={follow.isPending && !follow.variables}
              onClick={() => follow.mutate(false)}
            >
              <BanIcon aria-hidden />
              Pas un abonnement
            </Button>
          </div>
        </FormSheetFooter>
      </HalfSheetContent>
    </Sheet>
  )

  /** Back to no item (it was made here), or to its status before. */
  function undoFollow(id: string, previous: RecurringStatus | null) {
    return previous === null
      ? removeRecurringItem(id)
      : updateRecurringItem(id, { status: previous })
  }
}
