import { Button, cn } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BanIcon, CheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { ROW_BUTTON } from '#/lib/row-list'
import { formatDayMonth, formatRelativeDay } from './format'
import {
  afterRecurringChanged,
  recurringErrorMessage,
  UNDO_TOAST_MS,
  updateRecurringItem,
} from './queries'
import { BandCard, BandCount } from './BandCard'
import { RecurringAvatar } from './RecurringAvatar'
import { SECTIONS } from './sections'

/** Prepaid plans whose renewal asks to keep or cancel them. */
export function dueRenewals(items: readonly RecurringItemDto[]) {
  return items.filter((item) => item.renewalReminder && item.renewalDate)
}

/**
 * Prepaid subscriptions renewing within 30 days (#314, `renewalReminder`):
 * the moment to decide, one row each in the « À renouveler » card, its
 * two keys under it, a tap on the row opening the editor. « Garder »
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

  const due = dueRenewals(items)
  if (due.length === 0) return null
  const section = SECTIONS.renew
  return (
    <BandCard
      id="renewals-title"
      section={section}
      end={<BandCount value={due.length} label="à renouveler" />}
    >
      {/* One row each, its two keys under it (« A · Une carte par
          section », 2026-12-19): the decision in one tap. */}
      <ul className="space-y-0.5">
        {due.map((item) => (
          <li key={item.id} className="pb-1.5">
            <button
              type="button"
              onClick={() => onEdit(item)}
              aria-label={`Modifier ${item.name}`}
              className={cn(
                ROW_BUTTON,
                'flex min-w-0 items-center gap-3 px-2.5 py-2',
              )}
            >
              <RecurringAvatar
                item={item}
                today={today}
                color={section.color}
              />
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-baseline gap-x-2">
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {item.name}
                  </span>
                  <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                    {formatCents(item.typicalAmountCents)}
                  </span>
                </span>
                {/* What it is, in a few words (the owner, 2026-12-19: « à
                    renouveler » alone did not say it): the paid period
                    ends, keep it or cancel it. */}
                <span className="text-muted-foreground block truncate text-xs">
                  {item.termMonths} mois payés · fin{' '}
                  {formatRelativeDay(item.renewalDate!, today)}
                </span>
              </span>
            </button>
            <span className="flex gap-2 ps-2.5 min-[360px]:ps-[3.75rem]">
              <Button
                size="sm"
                pill
                variant="secondary"
                iconStart={<CheckIcon />}
                loading={keep.isPending && keep.variables.id === item.id}
                disabled={keep.isPending}
                onClick={() => keep.mutate(item)}
                aria-label={`Garder ${item.name}`}
                style={{
                  background: `color-mix(in oklab, ${section.color} 16%, transparent)`,
                  color: `color-mix(in oklab, ${section.color} 80%, var(--foreground))`,
                }}
              >
                Garder
              </Button>
              <Button
                size="sm"
                pill
                variant="secondary"
                iconStart={<BanIcon />}
                disabled={keep.isPending}
                onClick={() => onEnd(item)}
                aria-label={`Résilier ${item.name}`}
              >
                Résilier
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </BandCard>
  )
}
