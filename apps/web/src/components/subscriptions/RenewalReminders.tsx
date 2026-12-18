import { Button, Card, CardContent } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BanIcon, CheckIcon, RefreshCwIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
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
 * the moment to decide. « Garder » silences the reminder for this renewal
 * (the toast offers « Annuler »); « Résilier » opens the cancellation, set
 * to the renewal date.
 */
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

  const due = items.filter((item) => item.renewalReminder && item.renewalDate)
  if (due.length === 0) return null
  return (
    <section aria-label="Renouvellements à décider" className="space-y-2">
      {due.map((item) => (
        <Card key={item.id} size="sm">
          <CardContent className="space-y-3">
            {/* E (#1096): a row like the lists below, name and amount on
                one line, when and for how long under it; the sentence is
                read whole by screen readers. */}
            <div className="flex items-center gap-3">
              <RecurringAvatar item={item} today={today} />
              <p className="sr-only">
                {item.name} se renouvelle{' '}
                {formatRelativeDay(item.renewalDate!, today)},{' '}
                {formatCents(item.typicalAmountCents)} pour {item.termMonths}{' '}
                mois le {formatDayMonth(item.renewalDate!, today)},{' '}
                {item.accountName}
              </p>
              <div aria-hidden="true" className="min-w-0 flex-1 space-y-0.5">
                <p className="flex items-baseline gap-x-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {item.name}
                  </span>
                  <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                    {formatCents(item.typicalAmountCents)}
                  </span>
                </p>
                <p className="text-muted-foreground flex items-center gap-1 text-sm whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0">
                  <RefreshCwIcon />
                  <span className="truncate">
                    {formatRelativeDay(item.renewalDate!, today)} ·{' '}
                    {item.termMonths} mois · {item.accountName}
                  </span>
                </p>
              </div>
            </div>
            {/* Under 360px the words keep the room, not the icons. */}
            <div className="grid grid-cols-2 gap-2 max-[359px]:[&_button_svg:not([role=status])]:hidden">
              <Button
                outline
                iconStart={<CheckIcon />}
                loading={keep.isPending && keep.variables.id === item.id}
                disabled={keep.isPending}
                onClick={() => keep.mutate(item)}
              >
                Garder
              </Button>
              <Button
                outline
                variant="danger"
                iconStart={<BanIcon />}
                disabled={keep.isPending}
                onClick={() => onEnd(item)}
              >
                Résilier
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </section>
  )
}
