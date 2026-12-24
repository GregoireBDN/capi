import { formatWholeEuros } from './money'

/**
 * « À ranger » (#428, #996): a saving arrived, a transfer out or an expense
 * that envelopes can take. What a row says, the envelopes offered, the
 * parts chosen and what « Ranger » sends. The web and the phone read the
 * same rules; nothing is attached without « Ranger ».
 */

export type OfferKind = 'saving' | 'transfer' | 'expense'

/** What the rules read of an offer. */
export interface OfferShape {
  transaction: {
    transactionId: string
    accountId: string
    bookingDate: string
    amountCents: number
    label: string
    counterpartAccountId: string | null
  }
  /** For money in: the split key's parts; for money out: what each holds. */
  envelopes: readonly {
    envelopeId: string
    name: string
    amountCents: number
  }[]
}

export interface OfferItem<TOffer extends OfferShape = OfferShape> {
  kind: OfferKind
  offer: TOffer
}

export const OFFER_LABELS: Record<OfferKind, string> = {
  saving: 'Épargne arrivée',
  transfer: 'Virement sorti',
  expense: 'Dépense',
}

/** Every offer as one list: savings, then transfers, then expenses. */
export function offerItems<TOffer extends OfferShape>(offers: {
  savings: readonly TOffer[]
  transfers: readonly TOffer[]
  expenses: readonly TOffer[]
}): OfferItem<TOffer>[] {
  return [
    ...offers.savings.map((offer) => ({ kind: 'saving' as const, offer })),
    ...offers.transfers.map((offer) => ({ kind: 'transfer' as const, offer })),
    ...offers.expenses.map((offer) => ({ kind: 'expense' as const, offer })),
  ]
}

export const offerAmount = (offer: OfferShape) =>
  Math.abs(offer.transaction.amountCents)

/** « +120 € » for money in, « −45 € » for money out. */
export function signedOffer({ kind, offer }: OfferItem): string {
  return `${kind === 'saving' ? '+' : '−'}${formatWholeEuros(offerAmount(offer))}`
}

/** Where it happened: the account, « A → B » for a transfer, an expense's label. */
export function offerWhere(
  { kind, offer }: OfferItem,
  accountName: (id: string | null) => string,
): string {
  const { accountId, counterpartAccountId, label } = offer.transaction
  if (kind === 'transfer')
    return `${accountName(accountId)} → ${accountName(counterpartAccountId)}`
  return kind === 'saving' ? accountName(accountId) : label
}

/** Cents as the amount field shows them (« 120 », « 12,5 »). */
export function centsText(cents: number): string {
  return cents % 100 === 0
    ? String(cents / 100)
    : (cents / 100).toFixed(2).replace('.', ',')
}

type Parts = ReadonlyMap<string, number>

/**
 * Money out comes from one envelope: the first that holds it all, else the
 * one that holds the most (the owner can change it).
 */
function outOf(offer: OfferShape): Map<string, number> {
  const amount = offerAmount(offer)
  const choices = offer.envelopes
  if (choices.length === 0) return new Map()
  const best =
    choices.find((own) => own.amountCents >= amount) ??
    choices.reduce((a, b) => (b.amountCents > a.amountCents ? b : a))
  return new Map([[best.envelopeId, Math.min(best.amountCents, amount)]])
}

/** The parts an offer opens on: the split key for money in, one envelope for money out. */
export function firstParts({ kind, offer }: OfferItem): Map<string, number> {
  return kind === 'saving'
    ? new Map(offer.envelopes.map((own) => [own.envelopeId, own.amountCents]))
    : outOf(offer)
}

/**
 * The envelopes offered: money in goes to any envelope (the account's key
 * first); money out came from one of those holding money there.
 */
export function offerChoices(
  { kind, offer }: OfferItem,
  allIds: readonly string[],
): string[] {
  const own = offer.envelopes.map((envelope) => envelope.envelopeId)
  if (kind !== 'saving') return own
  return [...own, ...allIds.filter((id) => !own.includes(id))]
}

const sum = (parts: Parts) =>
  [...parts.values()].reduce((total, cents) => total + cents, 0)

export const partsTotal = sum

/** The most an envelope can take: what is not given yet, or what it holds. */
export function partLimit(
  { kind, offer }: OfferItem,
  parts: Parts,
  id: string,
): number {
  const amount = offerAmount(offer)
  if (kind === 'saving') return amount - sum(parts) + (parts.get(id) ?? 0)
  const held =
    offer.envelopes.find((own) => own.envelopeId === id)?.amountCents ?? 0
  return Math.min(held, amount)
}

/** An envelope tapped: in or out for money in, the only one for money out. */
export function toggledPart(
  item: OfferItem,
  parts: Parts,
  id: string,
): Map<string, number> {
  const incoming = item.kind === 'saving'
  const next = new Map(incoming ? parts : [])
  if (parts.has(id)) {
    if (incoming) next.delete(id)
  } else next.set(id, Math.max(partLimit(item, parts, id), 0))
  return next
}

/** An amount typed for an envelope, never past its limit. */
export function typedPart(
  item: OfferItem,
  parts: Parts,
  typed: { id: string; cents: number },
): Map<string, number> {
  return new Map(parts).set(
    typed.id,
    Math.min(typed.cents, partLimit(item, parts, typed.id)),
  )
}

/** The parts above zero, as « Ranger » sends them. */
export function partShares(parts: Parts) {
  return [...parts]
    .filter(([, cents]) => cents > 0)
    .map(([envelopeId, amountCents]) => ({ envelopeId, amountCents }))
}

/** What − and + move a part by. */
export const PART_STEP_CENTS = 10_00

/**
 * − or + on an envelope: + on one left out takes it in with all it can
 * take, − down to zero leaves it out, never past its limit.
 */
export function steppedPart(
  item: OfferItem,
  parts: Parts,
  step: { id: string; direction: 1 | -1 },
): Map<string, number> {
  const now = parts.get(step.id)
  if (now === undefined)
    return step.direction > 0
      ? toggledPart(item, parts, step.id)
      : new Map(parts)
  const cents = now + step.direction * PART_STEP_CENTS
  if (cents > 0) return typedPart(item, parts, { id: step.id, cents })
  const next = new Map(parts)
  next.delete(step.id)
  return next
}
