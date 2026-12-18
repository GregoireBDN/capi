import {
  Button,
  cn,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BanIcon, CheckIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { formatCents } from '#/lib/money'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { formatDayMonth, formatRelativeDay } from './format'
import {
  afterRecurringChanged,
  recurringErrorMessage,
  UNDO_TOAST_MS,
  updateRecurringItem,
} from './queries'
import { RecurringAvatar } from './RecurringAvatar'

/**
 * Prepaid subscriptions renewing within 30 days (#314, `renewalReminder`):
 * the moment to decide, one row each under « À renouveler », a tap opening
 * the details. « Garder » silences the reminder for this renewal
 * (the toast offers « Annuler »); « Résilier » opens the cancellation, set
 * to the renewal date.
 */
/** Prepaid plans whose renewal asks to keep or cancel them. */
export function dueRenewals(items: readonly RecurringItemDto[]) {
  return items.filter((item) => item.renewalReminder && item.renewalDate)
}

export function RenewalReminders({
  items,
  today,
  onEnd,
}: {
  items: readonly RecurringItemDto[]
  today: string
  onEnd: (item: RecurringItemDto) => void
}) {
  const queryClient = useQueryClient()
  const keep = useMutation({
    mutationFn: (item: RecurringItemDto) =>
      updateRecurringItem(item.id, { keepRenewal: true }),
    onSuccess: async (saved) => {
      await afterRecurringChanged(queryClient)
      let undone = false
      toast.success(
        `${saved.name} gardé · renouvellement le ${formatDayMonth(saved.renewalDate!, today)}`,
        {
          duration: UNDO_TOAST_MS,
          action: {
            label: 'Annuler',
            onClick: () => {
              if (undone) return
              undone = true
              void updateRecurringItem(saved.id, { keepRenewal: false })
                .then(() => afterRecurringChanged(queryClient))
                .catch(() =>
                  toast.error('Impossible d’annuler la modification.'),
                )
            },
          },
        },
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  const [open, setOpen] = useState<RecurringItemDto | null>(null)
  const due = dueRenewals(items)
  if (due.length === 0) return null
  return (
    <section aria-labelledby="renewals-title" className="space-y-1">
      {/* One row each (the owner, 2026-12-18: « une ligne par abonnement
          plutôt qu'une carte entière », no subtitle); a tap opens what
          renews when, « Garder » and « Résilier ». */}
      <SectionTitle id="renewals-title" title="À renouveler" />
      <ul className={ROW_LIST}>
        {due.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setOpen(item)}
              className={cn(
                ROW_BUTTON,
                'flex min-h-14 min-w-0 items-center gap-3 px-3 py-2',
              )}
            >
              <RecurringAvatar item={item} today={today} />
              <span className="sr-only">
                {item.name} se renouvelle{' '}
                {formatRelativeDay(item.renewalDate!, today)},{' '}
                {formatCents(item.typicalAmountCents)} pour {item.termMonths}{' '}
                mois
              </span>
              <span
                aria-hidden="true"
                className="min-w-0 flex-1 truncate font-medium"
              >
                {item.name}
              </span>
              <span
                aria-hidden="true"
                className="shrink-0 font-semibold whitespace-nowrap tabular-nums"
              >
                {formatCents(item.typicalAmountCents)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <RenewalSheet
        item={open}
        today={today}
        keeping={keep.isPending}
        onKeep={(item) => keep.mutate(item, { onSuccess: () => setOpen(null) })}
        onEnd={(item) => {
          setOpen(null)
          onEnd(item)
        }}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
    </section>
  )
}

/**
 * A renewal opened: the amount, when it renews and for how long, the
 * account, then « Garder » and « Résilier ».
 */
function RenewalSheet({
  item,
  today,
  keeping,
  onKeep,
  onEnd,
  onOpenChange,
}: {
  item: RecurringItemDto | null
  today: string
  keeping: boolean
  onKeep: (item: RecurringItemDto) => void
  onEnd: (item: RecurringItemDto) => void
  onOpenChange: (open: boolean) => void
}) {
  return (
    // A bottom sheet, like Budget's rows: a few facts and two keys.
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {item && (
          <>
            <SheetBar
              title={
                <span className="flex min-w-0 items-center gap-3">
                  <RecurringAvatar item={item} today={today} />
                  <span className="truncate">{item.name}</span>
                </span>
              }
            />
            <SheetDescription className="sr-only">
              Garder ou résilier ce renouvellement.
            </SheetDescription>
            <div className="space-y-5 px-4 pt-2">
              <div className="space-y-1">
                <p className="text-3xl font-bold tracking-tight tabular-nums">
                  {formatCents(item.typicalAmountCents)}
                </p>
                <p className="text-muted-foreground flex items-center gap-1.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
                  <RefreshCwIcon aria-hidden="true" />
                  <span>
                    {formatRelativeDay(item.renewalDate!, today)}, le{' '}
                    {formatDayMonth(item.renewalDate!, today)} ·{' '}
                    {item.termMonths} mois
                  </span>
                </p>
                <p className="text-muted-foreground text-sm">
                  {item.accountName}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="lg"
                  outline
                  iconStart={<CheckIcon />}
                  loading={keeping}
                  onClick={() => onKeep(item)}
                >
                  Garder
                </Button>
                <Button
                  size="lg"
                  outline
                  variant="danger"
                  iconStart={<BanIcon />}
                  disabled={keeping}
                  onClick={() => onEnd(item)}
                >
                  Résilier
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
