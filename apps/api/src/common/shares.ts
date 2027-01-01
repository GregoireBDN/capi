import { divideIntHalfEven } from '#/common/decimal'

/**
 * Share arithmetic for money owed (#359), also read by recurring items for
 * their own part of a shared charge (#1150). Integer cents only, never a
 * float: a division is rounded half to even, and the remainder of « parts
 * égales » stays with the owner.
 */

/** A share of a non-negative amount, rounded half to even. */
function divideShare(numerator: number, denominator: number): number {
  if (numerator < 0) throw new RangeError('Out of range')
  return divideIntHalfEven(numerator, denominator)
}

/**
 * Each person's part when `totalCents` is shared equally between `people`
 * (the owner included): the total ÷ n rounded half to even. The owner's
 * part is what is left (`ownPart`), so the parts always add up.
 */
export function equalPart(totalCents: number, people: number): number {
  if (!Number.isInteger(people) || people < 2) {
    throw new RangeError('At least two people share')
  }
  return divideShare(totalCents, people)
}

/** What is left to the owner once the others' parts are taken. */
export function ownPart(
  totalCents: number,
  partsCents: readonly number[],
): number {
  return totalCents - partsCents.reduce((sum, part) => sum + part, 0)
}

/** A share in basis points (5000 = half) of an amount, half to even. */
export function basisPointsOf(amountCents: number, bps: number): number {
  return divideShare(amountCents * bps, 10_000)
}

/** Share of a recurring charge: a fixed amount (capped at the charge) or a rate. */
export function recurringShareOf(
  chargeCents: number,
  share: { bps: number | null; amountCents: number | null },
): number {
  if (share.amountCents !== null)
    return Math.min(share.amountCents, chargeCents)
  return basisPointsOf(chargeCents, share.bps ?? 0)
}

/**
 * What each person owes of `totalCents`, at their rate: together they owe
 * their rates' sum, half to even, so two halves of an odd amount add up to
 * it exactly.
 */
export function partsOfTotal(
  totalCents: number,
  bps: readonly number[],
): number[] {
  let rates = 0
  let given = 0
  return bps.map((rate) => {
    rates += rate
    const part = basisPointsOf(totalCents, rates) - given
    given += part
    return part
  })
}

/** What several people owe together of `totalCents` (`partsOfTotal`). */
export function partsTotal(
  totalCents: number,
  parts: readonly { bps: number }[],
): number {
  return partsOfTotal(
    totalCents,
    parts.map((part) => part.bps),
  ).reduce((sum, part) => sum + part, 0)
}
