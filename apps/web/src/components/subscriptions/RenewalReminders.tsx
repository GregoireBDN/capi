import { DEFAULT_TERM, everyWords } from '@capi/shared/subscription-follow'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { dueRenewals } from '@capi/shared/recurring-page'
import { formatDayMonth, formatRelativeDay } from '@capi/shared/recurring'
import {
  afterRecurringChanged,
  recurringErrorMessage,
  UNDO_TOAST_MS,
  updateRecurringItem,
} from './queries'
import { BandCard, BandCount } from './BandCard'
import { DecisionRow, DecisionSheet } from './DecisionSheet'
import { SECTIONS } from './sections'

/**
 * Prepaid subscriptions renewing within 30 days (#314, `renewalReminder`):
 * the moment to decide, one short row each in the « À renouveler » card, a
 * tap opening the decision (`DecisionSheet`). « Garder »
 * silences the reminder for this renewal (the toast offers « Annuler »);
 * « Résilier » opens the cancellation, set to the renewal date.
 */
export function RenewalReminders({
  items,
  today,
  onEdit,
  onEnd,
}: {
  items: readonly RecurringItemDto[]
  today: string
  onEdit: (item: RecurringItemDto) => void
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
        `Renouvelé le ${formatDayMonth(saved.renewalDate!, today)} · ${saved.name}`,
        {
          duration: UNDO_TOAST_MS,
          action: {
            label: 'Annuler',
            onClick: () => {
              if (undone) return
              undone = true
              void updateRecurringItem(saved.id, { keepRenewal: false })
                .then(() => afterRecurringChanged(queryClient))
                .catch(() => toast.error('Impossible d’annuler'))
            },
          },
        },
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  const [open, setOpen] = useState<RecurringItemDto | null>(null)
  const due = dueRenewals(items)
  if (due.length === 0 && open === null) return null
  const section = SECTIONS.renew
  return (
    <BandCard
      id="renewals-title"
      section={section}
      hint="Bientôt finis"
      end={<BandCount value={due.length} label="à renouveler" />}
    >
      {/* One short row each, a tap opens the decision (the owner,
          2026-12-19: the row says little, the panel says more). */}
      <ul className="space-y-0.5">
        {due.map((item) => (
          <li key={item.id}>
            <DecisionRow
              item={item}
              today={today}
              color={section.color}
              amount={formatCents(item.typicalAmountCents)}
              line={`fin ${formatRelativeDay(item.renewalDate!, today)}`}
              onOpen={() => setOpen(item)}
            />
          </li>
        ))}
      </ul>
      <DecisionSheet
        item={open}
        today={today}
        color={section.color}
        amount={(item) => formatCents(item.typicalAmountCents)}
        facts={(item) => [
          `Payé ${everyWords(item.termMonths ?? DEFAULT_TERM)}`,
          `Fin le ${formatDayMonth(item.renewalDate!, today)}, ${formatRelativeDay(item.renewalDate!, today)}`,
          item.accountName,
        ]}
        explain="Garder : il repart pour la même durée. Résilier : il s’arrête à la fin."
        confirm={{
          label: 'Garder',
          loading: keep.isPending,
          onClick: () => {
            if (open) keep.mutate(open, { onSuccess: () => setOpen(null) })
          },
        }}
        refuse={{
          label: 'Résilier',
          danger: true,
          onClick: () => {
            if (!open) return
            setOpen(null)
            onEnd(open)
          },
        }}
        onMore={(item) => {
          setOpen(null)
          onEdit(item)
        }}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
    </BandCard>
  )
}
