import { formatBasisPoints, tooMuch } from './envelopes'
import { formatWholeEuros } from './money'

/**
 * An account's envelopes (#428): the balance cut between them, the split key, what to
 * reduce when the balance is under its envelopes, a move between two of
 * them. The web and the phone read the same rules.
 */

/** Stands for « Libre » where an envelope's id is expected. */
export const FREE = 'free'

export const FULL_BP = 10_000
/** A tap on − / + moves a share of the key by 5 %. */
export const KEY_STEP_BP = 500
/** The example saving « Pour 300 € épargnés sur ce compte ». */
export const KEY_EXAMPLE_CENTS = 30_000
/** A tap on − / + takes 10 € more or less from an envelope. */
export const REDUCE_STEP_CENTS = 1_000

/** An account's balance cut between its envelopes, « Libre » last. */
interface BalanceSplit<T> {
  envelopes: readonly T[]
  freeCents: number | null
}

/**
 * The gauge over an account's envelopes (the owner's « La jauge »,
 * 2027-01-01, in place of a bar on each row): a part per envelope holding
 * something, then « Libre » (`null`), what is free, and its words for a
 * reader. None while there is nothing to compare.
 */
export function balanceSplit<T extends { name: string; amountCents: number }>({
  envelopes,
  freeCents,
}: BalanceSplit<T>): {
  parts: { envelope: T | null; index: number; cents: number }[]
  freeCents: number
  label: string
} | null {
  const held = envelopes
    // Its place in the list, so its arc has its row's shade.
    .map((envelope, index) => ({
      envelope,
      index,
      cents: envelope.amountCents,
    }))
    .filter((part) => part.cents > 0)
  if (held.length === 0 || freeCents === null) return null
  const parts =
    freeCents > 0
      ? [...held, { envelope: null, index: envelopes.length, cents: freeCents }]
      : held
  return {
    parts,
    freeCents,
    label: parts
      .map((p) => `${p.envelope?.name ?? 'Libre'} ${formatWholeEuros(p.cents)}`)
      .join(', '),
  }
}

const total = (amounts: ReadonlyMap<string, number>) =>
  [...amounts.values()].reduce((sum, amount) => sum + amount, 0)

/** What the key leaves « libre », in basis points. */
export const keyFree = (key: ReadonlyMap<string, number>) =>
  FULL_BP - total(key)

/**
 * The key in a few words, its row in « Plus d’informations » (#1547): what
 * every saving sets aside.
 */
export const splitKeySummary = (key: { freeBasisPoints: number }) =>
  key.freeBasisPoints >= FULL_BP
    ? 'tout reste libre'
    : `${formatBasisPoints(FULL_BP - key.freeBasisPoints)} mis de côté`

/** The key with an envelope's share moved, never past what is « libre ». */
export function changeKey(
  key: ReadonlyMap<string, number>,
  envelopeId: string,
  delta: number,
): Map<string, number> {
  const now = key.get(envelopeId) ?? 0
  const next = Math.max(0, Math.min(now + delta, now + keyFree(key)))
  const copy = new Map(key)
  if (next === 0) copy.delete(envelopeId)
  else copy.set(envelopeId, next)
  return copy
}

/** What a share takes of the example saving, in cents. */
export const keyExample = (basisPoints: number) =>
  Math.floor((KEY_EXAMPLE_CENTS * basisPoints) / FULL_BP)

/** What is left « libre » of the example saving, once every share took its own. */
export const keyExampleFree = (key: ReadonlyMap<string, number>) =>
  KEY_EXAMPLE_CENTS -
  [...key.values()].reduce((sum, bp) => sum + keyExample(bp), 0)

/** What « Enregistrer » sends. */
export function keyShares(key: ReadonlyMap<string, number>) {
  return [...key.entries()]
    .filter(([, basisPoints]) => basisPoints > 0)
    .map(([envelopeId, basisPoints]) => ({ envelopeId, basisPoints }))
}

/** What is still to choose of `missingCents`. */
export const cutsLeft = (
  cuts: ReadonlyMap<string, number>,
  missingCents: number,
) => missingCents - total(cuts)

/**
 * What one tap takes less or more from an envelope, in cents: never more than
 * it holds, nor than what is missing; 0 when there is nothing to change.
 */
export function cutSteps(
  cuts: ReadonlyMap<string, number>,
  of: { id: string; heldCents: number; missingCents: number },
) {
  const now = cuts.get(of.id) ?? 0
  return {
    less: Math.min(REDUCE_STEP_CENTS, now),
    more: Math.min(
      REDUCE_STEP_CENTS,
      cutsLeft(cuts, of.missingCents),
      of.heldCents - now,
    ),
  }
}

/** One step more or less taken from an envelope. */
export function changeCut(
  cuts: ReadonlyMap<string, number>,
  step: { id: string; heldCents: number; up: boolean; missingCents: number },
): Map<string, number> {
  const now = cuts.get(step.id) ?? 0
  const { less, more } = cutSteps(cuts, step)
  return new Map(cuts).set(step.id, step.up ? now + more : now - less)
}

/** Why « Déplacer » cannot be done yet; null when it can. */
export function moveBetweenError(move: {
  from: string | null
  to: string | null
  cents: number | null
  availableCents: number
}): string | null {
  if (move.from === null || move.to === null)
    return 'Choisissez d’où et vers où.'
  if (move.cents === null || move.cents <= 0) return 'Indiquez un montant.'
  return tooMuch(move.cents, move.availableCents)
}
