/**
 * Where a crypto account's money and coins came from and went (#296), for
 * the web and the phone: a movement's words, which side can be linked, and
 * the list in a few words. Quantities are exact text, never a float.
 */

import { formatCents } from './money'
import { formatShortDay } from './period'

export interface MovementAccount {
  id: string
  name: string
}

/** What the rules read of one movement. */
export interface Movement {
  source: 'bank' | 'crypto'
  date: string
  from: MovementAccount | null
  to: MovementAccount | null
  amountCents: number | null
  asset: string | null
  quantity: string | null
  cryptoKind: 'withdrawal' | 'deposit' | null
  linkable: boolean
}

/** `0.010000000000000000` → `0,01`: exact text, never a float. */
export function movementQuantity(quantity: string): string {
  const [whole, fraction = ''] = quantity.split('.')
  const trimmed = fraction.replace(/0+$/, '')
  return trimmed === '' ? whole : `${whole},${trimmed}`
}

/** A bank transfer's euros, or the cost the coins left with. */
export function movementAmount(movement: Movement): string {
  if (movement.source === 'bank') return formatCents(movement.amountCents ?? 0)
  if (movement.amountCents !== null) {
    return `coût ${formatCents(movement.amountCents)}`
  }
  // A deposit back to the exchange carries no cost of its own.
  return movement.cryptoKind === 'withdrawal' ? 'coût inconnu' : ''
}

/** « 0,01 BTC », or nothing for a bank transfer. */
export const movementCoins = (movement: Movement): string | null =>
  movement.quantity === null
    ? null
    : `${movementQuantity(movement.quantity)} ${movement.asset ?? ''}`.trim()

/**
 * The two sides of a crypto movement: the exchange is the known one, the
 * other is the link the owner may set.
 */
export function movementLink(movement: Movement) {
  const withdrawal = movement.cryptoKind === 'withdrawal'
  return {
    exchange: withdrawal ? movement.from : movement.to,
    linked: withdrawal ? movement.to : movement.from,
    /** « Vers » a withdrawal's account, « Depuis » a deposit's. */
    direction: withdrawal ? 'Vers' : 'Depuis',
  }
}

/**
 * Whether its other account can be chosen here: a movement not linked yet
 * anywhere, a linked one only on its exchange's own page.
 */
export function movementEditable(
  movement: Movement,
  pageAccountId?: string,
): boolean {
  if (!movement.linkable) return false
  const { exchange, linked } = movementLink(movement)
  return linked === null || exchange?.id === pageAccountId
}

/** How many wait for their other account. */
export const unlinkedCount = (movements: readonly Movement[]): number =>
  movements.filter(
    (movement) =>
      movement.linkable && (movement.from === null || movement.to === null),
  ).length

/** « 2 à lier », else « 12 · le dernier le 3 févr. » (newest first). */
export function movementsSummary(
  movements: readonly Movement[],
  year: string,
): string {
  const unlinked = unlinkedCount(movements)
  return unlinked > 0
    ? `${unlinked} à lier`
    : `${movements.length} · le dernier le ${formatShortDay(movements[0].date, year)}`
}

/** What the list is, then how many wait. */
export function movementsAbout(movements: readonly Movement[]): string {
  const unlinked = unlinkedCount(movements)
  return (
    'Virements de la banque et cryptos envoyées entre vos comptes, sur 24 mois. Le coût d’un retrait (prix moyen d’achat) devient l’investi du compte qui le reçoit.' +
    (unlinked > 0
      ? ` ${unlinked === 1 ? 'Un mouvement est' : `${unlinked} mouvements sont`} à lier à son compte.`
      : '')
  )
}
