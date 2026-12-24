import { centsToInput, parseEurosToCents } from './amounts'
import { personRef, samePerson } from './people'
import type { Person } from './people'

/**
 * Share arithmetic of #359, as the API does it: integer cents, a division
 * rounded half to even, the remainder of « parts égales » on the owner.
 */

/** `numerator / denominator` rounded half to even (positive integers). */
export function divideHalfEven(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator < 0) return 0
  const quotient = Math.floor(numerator / denominator)
  const twiceRest = 2 * (numerator - quotient * denominator)
  if (twiceRest > denominator) return quotient + 1
  if (twiceRest < denominator) return quotient
  return quotient % 2 === 0 ? quotient : quotient + 1
}

export type ShareMode = 'half' | 'equal' | 'amount'

/**
 * Each other person's part of `totalCents` in a mode: half (one person), or
 * equal parts between them and the owner. Null for typed amounts.
 */
export function partOf(
  mode: ShareMode,
  totalCents: number,
  people: number,
): number | null {
  if (mode === 'amount' || people === 0) return null
  return mode === 'half' && people === 1
    ? divideHalfEven(totalCents, 2)
    : divideHalfEven(totalCents, people + 1)
}

/** « Quelqu’un a payé pour moi »: my part of the bill. */
export function myPartOf(
  mode: ShareMode,
  billCents: number,
  people: number,
): number | null {
  if (mode === 'amount') return null
  return divideHalfEven(billCents, mode === 'half' ? 2 : Math.max(2, people))
}

/**
 * What others carry of an expense the owner paid: each share minus the part
 * let go (#437; that part is his again). « Ma part » is the expense minus
 * this.
 */
export function othersPartCents(item: {
  shares: readonly {
    direction: string
    amountCents: number
    forgivenCents: number
  }[]
}): number {
  return item.shares
    .filter((s) => s.direction === 'owed_to_me')
    .reduce((sum, s) => sum + s.amountCents - s.forgivenCents, 0)
}

/** My part in cents: an equal share of the bill, or the amount typed. */
export function myPartCents(
  billCents: number,
  people: number | null,
  typed: string,
): number {
  return people === null
    ? (parseEurosToCents(typed) ?? 0)
    : (myPartOf('equal', billCents, people) ?? 0)
}

/** Who shares an expense and how (#359; a draft while adding one, #398). */
export interface ShareDraft {
  people: Person[]
  mode: ShareMode
  /** Typed amounts, per person (by index), in « Montants ». */
  texts: string[]
}

/** Nobody yet: what adding an expense starts from. */
export const EMPTY_SHARE: ShareDraft = { people: [], mode: 'equal', texts: [] }

/** Each person's part in cents (null where a typed amount is not valid). */
export function partsOf(
  draft: ShareDraft,
  totalCents: number,
): (number | null)[] {
  const each = partOf(draft.mode, totalCents, draft.people.length)
  return draft.people.map((_, index) =>
    each !== null ? each : parseEurosToCents(draft.texts[index] ?? ''),
  )
}

/** A draft every part of which is a positive amount, the owner's included. */
export function shareValid(draft: ShareDraft, totalCents: number): boolean {
  const parts = partsOf(draft, totalCents)
  const others = parts.reduce<number>((sum, part) => sum + (part ?? 0), 0)
  return parts.every((part) => part !== null && part > 0) && others < totalCents
}

/** The shares to send for a draft (`shareValid` first). */
export function sharesOf(draft: ShareDraft, totalCents: number) {
  const parts = partsOf(draft, totalCents)
  return draft.people.map((person, index) => ({
    ...personRef(person),
    amountCents: parts[index] ?? 0,
  }))
}

/** The figures as shown, to keep them when switching to « Montants ». */
function shownTexts(draft: ShareDraft, totalCents: number): string[] {
  return partsOf(draft, totalCents).map((part, index) =>
    part !== null ? centsToInput(part) : (draft.texts[index] ?? ''),
  )
}

/** « Moitié » with one person, « Parts égales » with several; typed stays typed. */
const modeFor = (mode: ShareMode, people: number): ShareMode =>
  mode === 'amount' ? 'amount' : people === 1 ? 'half' : 'equal'

/** The draft with one more person; the same when they already share it. */
export function shareWith(
  draft: ShareDraft,
  person: Person,
  totalCents: number,
): ShareDraft {
  if (draft.people.some((other) => samePerson(other, person))) return draft
  const people = [...draft.people, person]
  return {
    people,
    mode: modeFor(draft.mode, people.length),
    texts: [...shownTexts(draft, totalCents), ''],
  }
}

/** The draft without the person at `index`. */
export function shareWithout(
  draft: ShareDraft,
  index: number,
  totalCents: number,
): ShareDraft {
  const people = draft.people.filter((_, i) => i !== index)
  return {
    people,
    mode: modeFor(draft.mode, people.length),
    texts: shownTexts(draft, totalCents).filter((_, i) => i !== index),
  }
}

/** One choice for everyone: even parts, or amounts typed (the figures kept). */
export function shareAs(
  draft: ShareDraft,
  how: 'even' | 'amount',
  totalCents: number,
): ShareDraft {
  if (how === 'amount')
    return { ...draft, mode: 'amount', texts: shownTexts(draft, totalCents) }
  return { ...draft, mode: draft.people.length === 1 ? 'half' : 'equal' }
}
