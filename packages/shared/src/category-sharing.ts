import { centsToInput } from './amounts'
import { EMPTY_SHARE, shareDirectionOf } from './shares'
import type { ShareDraft } from './shares'
import { amountsOf } from './usual-share'
import type { SharedCategory } from './usual-share'

/**
 * Who says how an expense is shared (#1879): its category (« 60-40 sur les
 * courses », nothing to send, the API does it), « Juste pour moi », or the
 * owner by hand. One everywhere an expense is added or edited.
 */
export type SharedBy = 'category' | 'mine' | 'hand'

/** What the rules read of a transaction as saved. */
export interface SavedSharing {
  amountCents: number
  justForMe: boolean
  shares: readonly { direction: string; origin: string }[]
}

/** The shares of the side the owner paid or received. */
const sharesOn = ({ shares, amountCents }: SavedSharing) =>
  shares.filter((s) => s.direction === shareDirectionOf(amountCents))

/** Who decided for a transaction; nobody yet: its category would. */
export function sharedByOf(item: SavedSharing): SharedBy {
  const shares = sharesOn(item)
  if (shares.length === 0) return item.justForMe ? 'mine' : 'category'
  return shares.every((share) => share.origin === 'category')
    ? 'category'
    : 'hand'
}

/** An expense, or a part of a split one, in positive cents. */
export interface ExpenseLine {
  categoryId: string | null
  amountCents: number
}

/**
 * What the shared categories make of an expense that day, a person once;
 * null when none of its lines is in a shared category.
 */
export function usualShareOf(
  shared: readonly SharedCategory[],
  lines: readonly ExpenseLine[],
  day: string,
): ShareDraft | null {
  const people = new Map<string, { name: string; cents: number }>()
  for (const { categoryId, amountCents } of lines) {
    const parts = (
      shared.find((one) => one.category.id === categoryId)?.parts ?? []
    ).filter((part) => part.from <= day)
    amountsOf(amountCents, parts).forEach((cents, index) => {
      const { contactId, contactName } = parts[index]
      const before = people.get(contactId)?.cents ?? 0
      people.set(contactId, { name: contactName, cents: before + cents })
    })
  }
  if (people.size === 0) return null
  const all = [...people].map(([contactId, person]) => ({
    contactId,
    ...person,
  }))
  return {
    people: all.map(({ contactId, name }) => ({ contactId, name })),
    mode: 'amount',
    texts: all.map(({ cents }) => centsToInput(cents)),
  }
}

/** How an expense is shared, as the screens show it. */
export interface Sharing {
  /** What its category makes of it; null when it is not a shared one. */
  usual: ShareDraft | null
  /** Who shares it now, whoever decided. */
  share: ShareDraft
  by: SharedBy
}

/** Adding: the people chosen win, then « Juste pour moi », then the category. */
export function addedSharing(
  usual: ShareDraft | null,
  { share, justForMe }: { share: ShareDraft; justForMe: boolean },
): Sharing {
  if (share.people.length > 0) return { usual, share, by: 'hand' }
  if (justForMe) return { usual, share: EMPTY_SHARE, by: 'mine' }
  return { usual, share: usual ?? EMPTY_SHARE, by: 'category' }
}

/**
 * Who decides once the people of an expense were changed by hand: nobody
 * left on one its category shares, or that had shares, is « Juste pour moi »
 * (they must not come back).
 */
export function byAfter(
  share: ShareDraft,
  usual: ShareDraft | null,
  item?: SavedSharing,
): SharedBy {
  if (share.people.length > 0) return 'hand'
  const had = item !== undefined && sharesOn(item).length > 0
  return usual !== null || had ? 'mine' : 'category'
}

/**
 * What to send so that `by` decides, when it was not so (`hand` sends its
 * shares). Taking the shares off is « Juste pour moi »; without any, the
 * mark says it.
 */
export function sharingBody(
  item: SavedSharing,
  by: 'category' | 'mine',
): { justForMe?: boolean; shares?: { shares: [] } } {
  const shared = sharesOn(item).length > 0
  return {
    ...(shared && by === 'mine' ? {} : { justForMe: by === 'mine' }),
    ...(shared ? { shares: { shares: [] } } : {}),
  }
}
