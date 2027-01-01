import type { Sharing } from '@capi/shared/category-sharing'
import { partFor } from '@capi/shared/charge-part'
import { EMPTY_SHARE } from '@capi/shared/shares'
import type { ShareDraft } from '@capi/shared/shares'
import { PeoplePicker } from '#/add/PeoplePicker'
import type { RecurringItemDto } from '#/api/types.gen'
import { DetailPage } from '#/operations/DetailPage'
import { CategorySharingCard } from '#/owed/CategorySharingCard'
import { SectionTitle } from '#/ui/SectionTitle'
import { ChargePartFields } from './ChargePartFields'
import type { ItemShare } from './use-share'

/** What its category makes of a charge, unless it is « Juste pour moi ». */
const sharingOf = (usual: ShareDraft, mine: boolean): Sharing => ({
  usual,
  share: mine ? EMPTY_SHARE : usual,
  by: mine ? 'mine' : 'category',
})

/**
 * « Partager » (#359, #950) of a confirmed item: a person, then a percentage
 * (#1879, their usual one first) or a fixed amount of each charge. In a
 * category shared with someone, its bar and « Juste pour moi » first.
 * Charges booked from this month on get their share; changing it changes
 * later charges only. Saved by the panel's « Enregistrer ».
 */
export function SharePage({
  item,
  share: { draft, usual, contacts, onChange },
  onBack,
}: {
  item: RecurringItemDto
  share: ItemShare
  onBack: () => void
}) {
  const { person, part, mine } = draft
  return (
    <DetailPage
      title="Partager"
      back={`Retour à ${item.name}`}
      onBack={onBack}
      foot={170}
    >
      {usual && !person && (
        <CategorySharingCard
          totalCents={item.typicalAmountCents}
          sharing={sharingOf(usual, mine)}
          onMine={(next) => onChange({ ...draft, mine: next })}
        />
      )}
      {usual && <SectionTitle>Partager autrement</SectionTitle>}
      <PeoplePicker
        label="Avec qui ?"
        contacts={contacts.filter(({ archivedAt }) => !archivedAt)}
        chosen={person ? [person] : []}
        onPick={(picked) =>
          onChange({
            person: picked,
            part: partFor(picked, item.share, contacts),
            mine: false,
          })
        }
        // In a shared category, a second tap goes back to its parts.
        onRemove={
          usual ? () => onChange({ ...draft, person: null }) : undefined
        }
      />
      {person && (
        <ChargePartFields
          name={person.name}
          chargeCents={item.typicalAmountCents}
          each={item.direction === 'credit' ? 'versement' : 'prélèvement'}
          part={part}
          onChange={(next) => onChange({ ...draft, part: next })}
        />
      )}
    </DetailPage>
  )
}
