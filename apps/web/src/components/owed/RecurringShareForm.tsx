import { SheetBar, SheetDescription } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BanIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { RecurringItemDto } from '#/api/types.gen'
import { currentDay } from '@capi/shared/calendar'
import { usualShareOf } from '@capi/shared/category-sharing'
import {
  partBody,
  partFor,
  partMissing,
  savedPart,
} from '@capi/shared/charge-part'
import type { ChargePart } from '@capi/shared/charge-part'
import { EMPTY_SHARE, personRef } from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'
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

/** What the screen holds: someone and their part, or nobody on its own. */
interface Draft {
  person: Person | null
  part: ChargePart
  /** « Juste pour moi »: not even by its category. */
  mine: boolean
}

function savedDraft(item: RecurringItemDto): Draft {
  const { share, justForMe } = item
  return {
    person: share
      ? { contactId: share.contactId, name: share.contactName }
      : null,
    part: savedPart(share),
    mine: justForMe,
  }
}

/**
 * Saves the draft: their share, « Juste pour moi », or none of its own (its
 * category's, when it is a shared one). Answers what the toast says.
 */
async function saveDraft(
  item: RecurringItemDto,
  draft: Draft,
  byCategory: boolean,
): Promise<string> {
  const { person, part, mine } = draft
  if (person) {
    await setRecurringShare(item.id, {
      ...personRef(person),
      ...partBody(part),
      // A share changed keeps its start; a new one starts this month.
      from: item.share?.from ?? `${currentDay().slice(0, 7)}-01`,
    })
    return `Partage enregistré · ${item.name}, avec ${person.name}`
  }
  if (item.share && !mine) await clearRecurringShare(item.id)
  else await keepRecurringForMe(item.id, mine)
  if (mine) return `Juste pour toi · ${item.name}`
  return `Partage ${byCategory ? 'enregistré' : 'arrêté'} · ${item.name}`
}

/** What its category makes of a charge (#1879); null when it is not shared. */
function useUsualShare(item: RecurringItemDto): ShareDraft | null {
  const shared = useCategoryShares()
  if (item.direction === 'credit') return null
  const { categoryId, typicalAmountCents: amountCents } = item
  return usualShareOf(shared, [{ categoryId, amountCents }], currentDay())
}

/** Saves a draft, then back to the item. */
function useSaveShare(
  item: RecurringItemDto,
  byCategory: boolean,
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (next: Draft) => saveDraft(item, next, byCategory),
    onSuccess: async (message) => {
      onDone()
      await afterOwedChanged(queryClient)
      toast.success(message)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
}

/** What can be sent of the draft: something changed, nothing missing. */
function isReady(item: RecurringItemDto, draft: Draft, byCategory: boolean) {
  // Nobody chosen is only an answer when its category shares it.
  const missing = draft.person ? partMissing(draft.part) : !byCategory
  return !missing && JSON.stringify(draft) !== JSON.stringify(savedDraft(item))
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
  const usual = useUsualShare(item)
  const [draft, setDraft] = useState(() => savedDraft(item))
  const { person, part, mine } = draft
  const each = item.direction === 'credit' ? 'versement' : 'prélèvement'

  const save = useSaveShare(item, usual !== null, onDone)
  const pending = save.isPending
  const stopping = pending && save.variables !== draft
  const ready = !pending && isReady(item, draft, usual !== null)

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
                onClick: () =>
                  save.mutate({ ...draft, person: null, mine: usual !== null }),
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
