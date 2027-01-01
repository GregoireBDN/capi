import { toEpochDay } from '#/common/calendar'
import { normalizeLabel } from './label'
import { significantTokens, tokenOverlap } from './label-similarity'

/**
 * Pairing of the expected charges (#661) with bank rows: at import, when a
 * charge is about to be created, and for the merge by hand.
 * Pure functions only: no I/O, no logging (labels and amounts are private
 * data).
 *
 * A bank read words a label differently from the bank's own export (#1522),
 * so the subscription's merchant key and the row's are often not equal:
 *
 * - a direct debit carries its mandate reference right after the creditor,
 *   which cuts the key there (`OPERATEUR` for `OPERATEUR VOTRE FORFAIT`);
 * - a card payment names the merchant's town where the export writes the
 *   amount in its currency (`D00 XX00 DUBL EDITEUR` for `EUR EDITEUR`);
 * - some card payments name nobody (`PAIEMENT CB 0312 4,50 EUR`).
 *
 * The stored keys stay as they are; the match reads them more widely
 * instead (`merchantFit`), the surest reading first.
 */

export interface ExpectedLink {
  recurringItemId: string
  /** The occurrence's day (`expected_on`). */
  on: string
  /** The subscription's merchant key (`recurring_items.merchant_key`). */
  merchantKey: string
  /** The subscription's name, for the preview. */
  name: string
  /**
   * Added by hand, no bank row seen yet (#914): its merchant key comes from
   * its name, so a row of the same amount matches it too.
   */
  byAmount?: boolean
}

export interface ExpectedCharge {
  id: string
  bookingDate: string
  amountCents: number
  expected?: ExpectedLink | null
}

interface BankRow {
  bookingDate: string
  amountCents: number
  rawLabel: string
  merchantKey?: string | null
}

/**
 * How surely a row is a subscription's charge, the surest first:
 * `SAME` key (or, added by hand, the same amount), one key is the other's
 * `FIRST_WORDS`, the `SAME_WORDS` at the same amount, a card payment naming
 * `NOBODY` at the same amount.
 */
export const MerchantFit = {
  SAME: 0,
  FIRST_WORDS: 1,
  SAME_WORDS: 2,
  NOBODY: 3,
} as const
type Fit = (typeof MerchantFit)[keyof typeof MerchantFit]

/**
 * Two merchant keys name the same merchant: equal, or one is the other's
 * first words (`TOTAL` and `TOTAL ACCESS`). A missing key never matches.
 */
export function sameMerchant(a: string | null, b: string | null): boolean {
  if (!a || !b) return false
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `)
}

/**
 * Whether `row` may be the charge of `expected`, and how surely; null when
 * it may not. Only an equal key or shared first words match at another
 * amount (a new price is still the charge): the wider readings need the
 * very same amount.
 */
export function merchantFit(
  expected: ExpectedLink,
  row: BankRow,
  sameAmount: boolean,
): Fit | null {
  const rowKey = row.merchantKey ?? null
  if (expected.merchantKey === rowKey) return MerchantFit.SAME
  // Added by hand: its key is its name, not a bank's word, so only the
  // amount speaks for it.
  if (expected.byAmount) return sameAmount ? MerchantFit.SAME : null
  const rowWords = significantTokens(rowKey ?? '')
  const words = significantTokens(expected.merchantKey)
  // First words that name somebody: `EUR` alone is an amount's currency.
  if (
    sameMerchant(expected.merchantKey, rowKey) &&
    Math.min(rowWords.size, words.size) > 0
  ) {
    return MerchantFit.FIRST_WORDS
  }
  if (!sameAmount) return null
  if (tokenOverlap(words, rowWords) === 1) return MerchantFit.SAME_WORDS
  return rowWords.size === 0 && isCardPayment(row) ? MerchantFit.NOBODY : null
}

function isCardPayment(row: BankRow): boolean {
  const { operationType } = normalizeLabel(row.rawLabel, row.amountCents)
  return operationType === 'card_payment'
}

interface Candidate {
  i: number
  j: number
  fit: Fit
  dayDiff: number
  /** The bank row is booked before the occurrence's day. */
  early: boolean
  sameAmount: boolean
}

/**
 * Pairs the expected charges with rows of their subscription's merchant
 * (`merchantFit`), of the same sign, whose day is at most `toleranceDays`
 * from the occurrence's: the surest reading of the merchant first; then,
 * for a key that is only alike, the same amount; then the closest day, the
 * same amount, a row booked on or after the day, file order. One to one.
 *
 * A charge left with a second row as likely as the first (the same reading,
 * the same answer on the amount, paired with no other charge) is
 * `ambiguous`: nothing says which row it is, so it is paired with none and
 * the owner merges it by hand. Everything is an index of `rows` or `manual`.
 */
export function matchExpected<T extends ExpectedCharge>(
  rows: readonly (BankRow | null)[],
  manual: readonly T[],
  toleranceDays: number,
): {
  pairs: { row: number; manual: number; fit: Fit }[]
  ambiguous: number[]
} {
  const candidates: Candidate[] = []
  rows.forEach((row, i) => {
    if (!row) return
    const rowDay = toEpochDay(row.bookingDate)
    manual.forEach((m, j) => {
      if (!m.expected) return
      if (Math.sign(m.amountCents) !== Math.sign(row.amountCents)) return
      const sameAmount = m.amountCents === row.amountCents
      const fit = merchantFit(m.expected, row, sameAmount)
      if (fit === null) return
      const delta = rowDay - toEpochDay(m.expected.on)
      const dayDiff = Math.abs(delta)
      if (dayDiff > toleranceDays) return
      candidates.push({ i, j, fit, dayDiff, early: delta < 0, sameAmount })
    })
  })
  candidates.sort(
    (a, b) =>
      a.fit - b.fit ||
      Number(b.sameAmount) - Number(a.sameAmount) ||
      a.dayDiff - b.dayDiff ||
      Number(a.early) - Number(b.early) ||
      a.i - b.i ||
      compareManual(manual[a.j], manual[b.j]),
  )
  const chosen: Candidate[] = []
  const usedRows = new Set<number>()
  const usedManual = new Set<number>()
  for (const c of candidates) {
    if (usedRows.has(c.i) || usedManual.has(c.j)) continue
    usedRows.add(c.i)
    usedManual.add(c.j)
    chosen.push(c)
  }
  const unclear = (pair: Candidate) =>
    candidates.some(
      (c) =>
        c.j === pair.j &&
        !usedRows.has(c.i) &&
        c.fit === pair.fit &&
        c.sameAmount === pair.sameAmount,
    )
  return {
    pairs: chosen
      .filter((c) => !unclear(c))
      .map((c) => ({ row: c.i, manual: c.j, fit: c.fit })),
    ambiguous: chosen.filter(unclear).map((c) => c.j),
  }
}

/** Deterministic tie-break, independent of the order `manual` came in. */
export function compareManual(
  a: { id: string; bookingDate: string },
  b: { id: string; bookingDate: string },
): number {
  if (a.bookingDate !== b.bookingDate) {
    return a.bookingDate < b.bookingDate ? -1 : 1
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}
