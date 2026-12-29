import { Button, SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { RecurringItemDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { withModule } from '#/lib/modules'
import { currentDay } from '@capi/shared/calendar'
import { PeoplePicker } from './PeoplePicker'
import {
  afterOwedChanged,
  clearRecurringShare,
  contactsQuery,
  owedErrorMessage,
  setRecurringShare,
} from './queries'
import { personRef } from '@capi/shared/shares'
import type { Person } from '@capi/shared/shares'

type How = 'half' | 'amount'

/**
 * « Partager », a screen of the editor (#1253), of a confirmed recurring debit (#359, the partner
 * case), or credit (#950, the housing benefit for two): a person and half or a fixed amount of each charge. Each charge
 * booked from this month on gets their share (unless it has its own);
 * changing the share changes later charges only. Applied at once.
 */
function RecurringShareSection({
  item,
  onDone,
}: {
  item: RecurringItemDto
  /** Its share saved or cleared: back to the item. */
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const contacts = useQuery(contactsQuery())
  const share = item.share
  const [person, setPerson] = useState<Person | null>(
    share ? { contactId: share.contactId, name: share.contactName } : null,
  )
  const [how, setHow] = useState<How>(
    share?.amountCents != null ? 'amount' : 'half',
  )
  const [amount, setAmount] = useState(
    share?.amountCents != null ? centsToInput(share.amountCents) : '',
  )
  const amountCents = parseEurosToCents(amount) ?? 0
  // A recurring income partly someone else's (#950): their part of each
  // credit is what the owner owes them.
  const credit = item.direction === 'credit'
  const each = credit ? 'versement' : 'prélèvement'
  const ok = person !== null && (how === 'half' || amountCents > 0)

  const save = useMutation({
    mutationFn: () =>
      setRecurringShare(item.id, {
        ...personRef(person!),
        ...(how === 'half' ? { bps: 5_000 } : { amountCents }),
        // A share changed keeps its start; a new one starts this month.
        from: share?.from ?? `${currentDay().slice(0, 7)}-01`,
      }),
    onSuccess: async (saved) => {
      onDone()
      await afterOwedChanged(queryClient)
      toast.success(
        `Partage enregistré · ${item.name}, avec ${saved.contactName}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const clear = useMutation({
    mutationFn: () => clearRecurringShare(item.id),
    onSuccess: async () => {
      onDone()
      await afterOwedChanged(queryClient)
      toast.success(`Partage arrêté · ${item.name}`)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })

  return (
    <div className="space-y-5">
      <PeoplePicker
        single
        label="Avec qui ?"
        contacts={contacts.data ?? []}
        chosen={person ? [person] : []}
        onPick={setPerson}
      />
      <SegmentedControl
        fullWidth
        aria-label="Sa part"
        value={how}
        onValueChange={setHow}
      >
        <SegmentedControlItem value="half">Moitié</SegmentedControlItem>
        <SegmentedControlItem value="amount">Montant</SegmentedControlItem>
      </SegmentedControl>
      {how === 'amount' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">Sa part de chaque {each}</span>
          <AmountField
            aria-label={`Sa part de chaque ${each}`}
            groupClassName="w-[8rem]"
            className="text-right"
            value={amount}
            onValueChange={setAmount}
          />
        </div>
      )}
      <div className="grid gap-2">
        <Button
          type="button"
          size="xl"
          pill
          disabled={!ok}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Enregistrer le partage
        </Button>
        {share && (
          <Button
            type="button"
            size="xl"
            pill
            ghost
            variant="secondary"
            loading={clear.isPending}
            onClick={() => clear.mutate()}
          >
            Ne plus partager
          </Button>
        )}
      </div>
    </div>
  )
}

/** `RecurringShareSection` while the shared-expenses module is on (#982), for the core screens. */
export const RecurringShareSectionIfOn = withModule(
  'shared-expenses',
  RecurringShareSection,
)
