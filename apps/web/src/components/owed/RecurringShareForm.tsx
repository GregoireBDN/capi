import { SheetBar, SheetDescription } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BanIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { RecurringItemDto } from '#/api/types.gen'
import { currentDay } from '@capi/shared/calendar'
import { partFor } from '@capi/shared/charge-part'
import {
  recurringShareSave,
  savedShareDraft,
  shareDraftReady,
  stoppedShare,
  usualRecurringShare,
} from '@capi/shared/recurring-share'
import type {
  RecurringShareDraft,
  RecurringShareSave,
} from '@capi/shared/recurring-share'
import { EMPTY_SHARE } from '@capi/shared/shares'
import {
  FORM_SHEET_FORM,
  FormSheetBody,
  FormSheetSave,
} from '#/components/sheets'
import { withModule } from '#/lib/modules'
import { useCategoryShares } from './category-shares'
import { CategorySharingCard } from './CategorySharingCard'
import { ChargePartFields } from './ChargePartFields'
import { PeoplePicker } from './PeoplePicker'
import {
  afterOwedChanged,
  clearRecurringShare,
  contactsQuery,
  keepRecurringForMe,
  owedErrorMessage,
  setRecurringShare,
} from './queries'

/** Saves a draft in one request; answers what the toast says. */
async function send(id: string, save: RecurringShareSave): Promise<string> {
  if (save.by === 'share') await setRecurringShare(id, save.body)
  else if (save.by === 'clear') await clearRecurringShare(id)
  else await keepRecurringForMe(id, save.justForMe)
  return save.done
}

/** Saves a draft, then back to the item. */
function useSaveShare(
  item: RecurringItemDto,
  byCategory: boolean,
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: RecurringShareDraft) =>
      send(
        item.id,
        recurringShareSave(item, next, { byCategory, today: currentDay() }),
      ),
    onSuccess: async (message) => {
      onDone()
      await afterOwedChanged(queryClient)
      toast.success(message)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
}

/**
 * « Partager », a screen of the editor (#1253), of a confirmed recurring
 * debit (#359, the partner case) or credit (#950, the housing benefit for
 * two): a person, then a percentage (#1879, their usual one first) or a
 * fixed amount of each charge. In a category shared with someone, its bar
 * and « Juste pour moi » first. Each charge booked from this month on gets
 * their share (unless it has its own); changing it changes later charges
 * only.
 */
function RecurringShareForm({
  item,
  onBack,
  onDone,
}: {
  item: RecurringItemDto
  /** ‹, back to the item; none when only its share was opened. */
  onBack?: () => void
  /** Its share saved or cleared. */
  onDone: () => void
}) {
  const contacts = useQuery(contactsQuery()).data ?? []
  const usual = usualRecurringShare(item, useCategoryShares(), currentDay())
  const [draft, setDraft] = useState(() => savedShareDraft(item))
  const { person, part, mine } = draft
  const each = item.direction === 'credit' ? 'versement' : 'prélèvement'

  const save = useSaveShare(item, usual !== null, onDone)
  const pending = save.isPending
  const stopping = pending && save.variables !== draft
  const ready = !pending && shareDraftReady(item, draft, usual !== null)

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) save.mutate(draft)
      }}
      className={FORM_SHEET_FORM}
    >
      <SheetBar
        title="Partager"
        onBack={onBack}
        backLabel={`Retour à ${item.name}`}
      />
      <SheetDescription className="sr-only">{item.name}</SheetDescription>
      <FormSheetBody className="space-y-5 pt-1 pb-6">
        {usual && !person && (
          <CategorySharingCard
            totalCents={item.typicalAmountCents}
            sharing={{
              usual,
              share: mine ? EMPTY_SHARE : usual,
              by: mine ? 'mine' : 'category',
            }}
            onMine={(next) => setDraft({ ...draft, mine: next })}
          />
        )}
        <PeoplePicker
          single={!usual}
          label={usual ? 'Partager autrement, avec qui ?' : 'Avec qui ?'}
          contacts={contacts}
          chosen={person ? [person] : []}
          onPick={(picked) =>
            setDraft({
              person: picked,
              part: partFor(picked, item.share, contacts),
              mine: false,
            })
          }
          onRemove={() => setDraft({ ...draft, person: null })}
        />
        {person && (
          <ChargePartFields
            name={person.name}
            chargeCents={item.typicalAmountCents}
            each={each}
            part={part}
            onChange={(next) => setDraft({ ...draft, part: next })}
          />
        )}
      </FormSheetBody>
      <FormSheetSave
        disabled={!ready}
        loading={pending && !stopping}
        second={
          item.share
            ? {
                icon: BanIcon,
                label: 'Ne plus partager',
                variant: 'danger',
                disabled: pending,
                // In a shared category, not shared is « Juste pour moi ».
                onClick: () => save.mutate(stoppedShare(draft, usual !== null)),
              }
            : undefined
        }
      />
    </form>
  )
}

/** `RecurringShareForm` while the shared-expenses module is on (#982), for the core screens. */
export const RecurringShareFormIfOn = withModule(
  'shared-expenses',
  RecurringShareForm,
)
