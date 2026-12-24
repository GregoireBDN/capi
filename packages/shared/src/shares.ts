import { centsToInput, parseEurosToCents } from './amounts'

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

/** Someone chosen: a known contact, or a new name (created on save). */
export interface Person {
  contactId: string | null
  name: string
}

/** Case- and accent-insensitive key of a name. */
export function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function samePerson(a: Person, b: Person): boolean {
  return a.contactId !== null && b.contactId !== null
    ? a.contactId === b.contactId
    : nameKey(a.name) === nameKey(b.name)
}

/** The API's way to name a person: by id, or by a new name. */
export function personRef(person: Person) {
  return person.contactId
    ? { contactId: person.contactId }
    : { contactName: person.name }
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

/**
 * The side a share of a line takes: others owe the owner on money out
 * (« J’ai payé pour quelqu’un »), he owes them their part of money in
 * (« Partager ce revenu », #950).
 */
export function shareDirectionOf(amountCents: number): 'owed_to_me' | 'i_owe' {
  return amountCents < 0 ? 'owed_to_me' : 'i_owe'
}

/** What the share rules read of a transaction. */
export interface SharedRow {
  amountCents: number
  shares: readonly {
    direction: string
    contactId: string
    contactName: string
    amountCents: number
  }[]
}

/** Who owes what now on `item`, as the screen edits it. */
export function shareDraftOf(item: SharedRow): ShareDraft {
  // Money out: what others owe on it; money in (#950): their part of it.
  const shares = item.shares.filter(
    (s) => s.direction === shareDirectionOf(item.amountCents),
  )
  const people = shares.map((s) => ({
    contactId: s.contactId,
    name: s.contactName,
  }))
  const total = Math.abs(item.amountCents)
  const amounts = shares.map((s) => s.amountCents)
  const mode: ShareMode =
    people.length === 1 && amounts[0] === partOf('half', total, 1)
      ? 'half'
      : people.length > 1 &&
          amounts.every((a) => a === partOf('equal', total, people.length))
        ? 'equal'
        : people.length === 0
          ? 'equal'
          : 'amount'
  return { people, mode, texts: amounts.map(centsToInput) }
}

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

/** The figures as shown, to keep them when switching to « Montants ». */
function shownTexts(draft: ShareDraft, totalCents: number): string[] {
  return partsOf(draft, totalCents).map((part, index) =>
    part !== null ? centsToInput(part) : (draft.texts[index] ?? ''),
  )
}

/** « Moitié » with one person, « Parts égales » with several; typed stays. */
function modeFor(mode: ShareMode, people: number): ShareMode {
  if (mode === 'amount') return 'amount'
  return people === 1 ? 'half' : 'equal'
}

/** The draft with one more person; the same when already in. */
export function withPerson(
  draft: ShareDraft,
  totalCents: number,
  person: Person,
): ShareDraft {
  if (draft.people.some((p) => samePerson(p, person))) return draft
  const people = [...draft.people, person]
  return {
    people,
    mode: modeFor(draft.mode, people.length),
    texts: [...shownTexts(draft, totalCents), ''],
  }
}

/** The draft without the person at `index`. */
export function withoutPerson(
  draft: ShareDraft,
  totalCents: number,
  index: number,
): ShareDraft {
  const people = draft.people.filter((_, i) => i !== index)
  return {
    people,
    mode: modeFor(draft.mode, people.length),
    texts: shownTexts(draft, totalCents).filter((_, i) => i !== index),
  }
}

/** The draft with amounts typed (the figures shown kept), or even parts. */
export function withTyped(
  draft: ShareDraft,
  totalCents: number,
  typed: boolean,
): ShareDraft {
  return typed
    ? { ...draft, mode: 'amount', texts: shownTexts(draft, totalCents) }
    : { ...draft, mode: draft.people.length === 1 ? 'half' : 'equal' }
}
