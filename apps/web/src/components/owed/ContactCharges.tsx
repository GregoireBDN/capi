import { ConfirmDialog, IconDisc, SETTING_GROUP_CLASS } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { monthDayLabel } from '@capi/shared/monthly-charges'
import { QUESTIONS } from '@capi/shared/questions'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { ContactSharedItemDto } from '#/api/types.gen'
import { NO_CATEGORY } from '#/components/categories'
import { SectionTitle } from '#/components/shared'
import { ROW_BUTTON } from '#/lib/row-list'
import { toast } from '#/lib/toast'
import { stopContactCharge } from './contact-charges'
import { shortDay } from './format'
import { afterOwedChanged, contactOwedQuery, owedErrorMessage } from './queries'

/**
 * « Payé par Camille »: what they pay every month from their own account,
 * the owner's part noted by Capi (#1027). A page of settings: the day, never
 * the amount; a tap offers to stop one (the debts already noted stay).
 */
export function ContactCharges({
  contact,
}: {
  contact: { id: string; name: string }
}) {
  const owed = useQuery(contactOwedQuery(contact.id))
  const charges = (owed.data?.sharedItems ?? []).flatMap((item) =>
    item.contactChargeId ? [{ item, id: item.contactChargeId }] : [],
  )
  if (charges.length === 0) return null
  return (
    <section aria-labelledby="contact-charges" className="space-y-2">
      <SectionTitle id="contact-charges" title={`Payé par ${contact.name}`} />
      <ul aria-label="Charges payées" className={SETTING_GROUP_CLASS}>
        {charges.map(({ item, id }) => (
          <li key={id}>
            <ChargeRow item={item} chargeId={id} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ChargeRow({
  item,
  chargeId,
}: {
  item: ContactSharedItemDto
  chargeId: string
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const stop = useMutation({
    mutationFn: () => stopContactCharge(chargeId),
    onSuccess: async () => {
      setOpen(false)
      await afterOwedChanged(queryClient)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button
          type="button"
          className={cn(ROW_BUTTON, 'min-h-[56px] gap-2.5 px-3 text-[16px]')}
        >
          <IconDisc
            color={item.categoryColor ?? NO_CATEGORY}
            monogram={item.name}
            size="lg"
          />
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          <span className="text-muted-foreground shrink-0 whitespace-nowrap">
            {item.startsOn
              ? `dès le ${shortDay(item.startsOn)}`
              : monthDayLabel(item.dayOfMonth ?? 31)}
          </span>
        </button>
      }
      question={QUESTIONS.stopCharge(item.name, !item.startsOn)}
      loading={stop.isPending}
      onConfirm={() => stop.mutate()}
    />
  )
}
