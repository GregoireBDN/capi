/**
 * « Dépenses partagées » (#359): the people of the list, one line each, and
 * what a person's shared charges of the month still hold.
 */

/** A person's row of one of the two lists. */
interface OwedRow {
  contactId: string
  name: string
  owedCents: number
  linked: boolean
  newCount: number
}

/** A shared charge of the month. */
interface ExpectedCharge {
  contactId: string
  contactName: string
  expectedCents: number
  receivedCents: number
  date: string
  receivableId: string | null
}

interface OwedList {
  contacts: readonly OwedRow[]
  settled: readonly OwedRow[]
}

/**
 * One person of « Dépenses partagées » (#1070, the owner's « A · Balance »):
 * where they stand both ways in one signed figure, and beside it, never in
 * it, what is still to come from the recurring items shared with them and
 * not booked yet (a booked charge is already a receivable, so in the net).
 */
export interface PersonLine {
  contactId: string
  name: string
  linked: boolean
  newCount: number
  /** What they owe the owner minus what he owes them, now. */
  netCents: number
  /** Each way on its own, for the two-way bar. */
  owedToMeCents: number
  iOweCents: number
  /** Shared charges of the month not booked nor paid ahead yet. */
  toComeCents: number
  /** The day the first of them is expected. */
  toComeDate: string | null
}

const nobody = (contactId: string, name: string): PersonLine => ({
  contactId,
  name,
  linked: false,
  newCount: 0,
  netCents: 0,
  owedToMeCents: 0,
  iOweCents: 0,
  toComeCents: 0,
  toComeDate: null,
})

/**
 * The people of both lists, one line each: those with something open or to
 * come first (largest first), then those all settled.
 */
export function personLines(summary: {
  owedToMe: OwedList
  iOwe: OwedList
  expected: readonly ExpectedCharge[]
}): { open: PersonLine[]; settled: PersonLine[] } {
  const people = new Map<string, PersonLine>()
  const add = (row: OwedRow, sign: 1 | -1) => {
    const person = people.get(row.contactId) ?? {
      ...nobody(row.contactId, row.name),
      linked: row.linked,
    }
    person.newCount = Math.max(person.newCount, row.newCount)
    if (sign > 0) person.owedToMeCents += row.owedCents
    else person.iOweCents += row.owedCents
    // What they owe (their notes waiting included) minus what he owes them.
    person.netCents += sign * row.owedCents
    people.set(row.contactId, person)
  }
  for (const row of [...summary.owedToMe.contacts, ...summary.owedToMe.settled])
    add(row, 1)
  for (const row of [...summary.iOwe.contacts, ...summary.iOwe.settled])
    add(row, -1)
  for (const item of summary.expected) {
    if (item.receivableId !== null) continue
    const cents = Math.max(0, item.expectedCents - item.receivedCents)
    if (cents === 0) continue
    const person =
      people.get(item.contactId) ?? nobody(item.contactId, item.contactName)
    person.toComeCents += cents
    person.toComeDate =
      person.toComeDate && person.toComeDate < item.date
        ? person.toComeDate
        : item.date
    people.set(item.contactId, person)
  }
  const weight = (p: PersonLine) => Math.abs(p.netCents) + p.toComeCents
  const all = [...people.values()].sort(
    (a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name, 'fr'),
  )
  return {
    open: all.filter((p) => weight(p) > 0),
    settled: all.filter((p) => weight(p) === 0),
  }
}

type Charge = Pick<
  ExpectedCharge,
  'receivableId' | 'expectedCents' | 'receivedCents' | 'date'
>

/**
 * What they paid ahead for shared charges not booked yet (#1038), in all,
 * with the day of the first one; null when nothing is.
 */
export function paidAhead(
  expected: readonly Charge[],
): { cents: number; date: string } | null {
  const ahead = expected.filter(
    (item) => item.receivableId === null && item.receivedCents > 0,
  )
  if (ahead.length === 0) return null
  return {
    cents: ahead.reduce((sum, item) => sum + item.receivedCents, 0),
    date: ahead.map((item) => item.date).sort()[0],
  }
}

/** Their shared charges of the month not booked nor paid ahead yet. */
export function toCome<T extends Charge>(expected: readonly T[]): T[] {
  return expected.filter(
    (item) =>
      item.receivableId === null && item.expectedCents > item.receivedCents,
  )
}
