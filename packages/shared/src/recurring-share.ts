import { usualShareOf } from './category-sharing'
import { partBody, partMissing, savedPart } from './charge-part'
import type { ChargePart, SharedItem } from './charge-part'
import { personRef } from './shares'
import type { Person, ShareDraft } from './shares'
import type { SharedCategory } from './usual-share'

/** What the « Partager » of a recurring item reads of it (#359, #1879). */
interface ShareableItem extends Pick<SharedItem, 'categoryParts'> {
  name: string
  direction: string
  categoryId: string | null
  typicalAmountCents: number
  justForMe: boolean
  share: (NonNullable<SharedItem['share']> & { from: string }) | null
}

/** What the screen holds: someone and their part, or nobody on its own. */
export interface RecurringShareDraft {
  person: Person | null
  part: ChargePart
  /** « Juste pour moi »: not even by its category. */
  mine: boolean
}

export const savedShareDraft = ({
  share,
  justForMe,
}: Pick<ShareableItem, 'share' | 'justForMe'>): RecurringShareDraft => ({
  person: share
    ? { contactId: share.contactId, name: share.contactName }
    : null,
  part: savedPart(share),
  mine: justForMe,
})

/** What its category makes of a charge; null when it is not a shared one. */
export const usualRecurringShare = (
  item: ShareableItem,
  shared: readonly SharedCategory[],
  today: string,
): ShareDraft | null =>
  item.direction === 'credit'
    ? null
    : usualShareOf(
        shared,
        [{ categoryId: item.categoryId, amountCents: item.typicalAmountCents }],
        today,
      )

/** What can be sent: something changed, nothing missing. */
export function shareDraftReady(
  item: ShareableItem,
  draft: RecurringShareDraft,
  byCategory: boolean,
): boolean {
  // Nobody chosen is only an answer when its category shares it.
  const missing = draft.person ? partMissing(draft.part) : !byCategory
  return (
    !missing && JSON.stringify(draft) !== JSON.stringify(savedShareDraft(item))
  )
}

/** The one request that saves a draft, and what the toast says of it. */
export type RecurringShareSave = { done: string } & (
  | {
      by: 'share'
      body: ReturnType<typeof personRef> &
        ReturnType<typeof partBody> & { from: string }
    }
  | { by: 'clear' }
  | { by: 'mine'; justForMe: boolean }
)

/**
 * Their share, « Juste pour moi », or none of its own (its category's, when
 * it is a shared one).
 */
export function recurringShareSave(
  item: ShareableItem,
  { person, part, mine }: RecurringShareDraft,
  { byCategory, today }: { byCategory: boolean; today: string },
): RecurringShareSave {
  if (person)
    return {
      by: 'share',
      body: {
        ...personRef(person),
        ...partBody(part),
        // A share changed keeps its start; a new one starts this month.
        from: item.share?.from ?? `${today.slice(0, 7)}-01`,
      },
      done: `Partage enregistré · ${item.name}, avec ${person.name}`,
    }
  const done = mine
    ? `Juste pour toi · ${item.name}`
    : `Partage ${byCategory ? 'enregistré' : 'arrêté'} · ${item.name}`
  return item.share && !mine
    ? { by: 'clear', done }
    : { by: 'mine', justForMe: mine, done }
}

/** « Ne plus partager »: in a shared category, it is « Juste pour moi ». */
export const stoppedShare = (
  draft: RecurringShareDraft,
  byCategory: boolean,
): RecurringShareDraft => ({ ...draft, person: null, mine: byCategory })
