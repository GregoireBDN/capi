/**
 * Deleting an account (#297), for the web and the phone: what goes with it
 * and the name to type first.
 */

import { isInvestmentType } from './accounts'
import type { AccountKind } from './dashboard'

/** How many rows of each kind go with the account. */
export interface DeletionCounts {
  transactions: number
  imports: number
  snapshots: number
  cryptoHoldings: number
  positionStatements: number
  dividends: number
  walletKeys: number
  recurringItems: number
  rules: number
}

export type DeletedKind = keyof DeletionCounts

/** What goes with the account, a row per kind of data it has. */
export function deletedWith(
  preview: DeletionCounts,
  account: { type: AccountKind },
): { kind: DeletedKind; count: number; label: string }[] {
  const kinds: [DeletedKind, string][] = [
    ['transactions', 'Opérations'],
    ['imports', 'Imports'],
    [
      'snapshots',
      isInvestmentType(account.type) ? 'Valeurs' : 'Soldes enregistrés',
    ],
    ['cryptoHoldings', 'Avoirs crypto'],
    ['positionStatements', 'Relevés de lignes'],
    ['dividends', 'Dividendes'],
    ['walletKeys', 'Clés de wallet'],
    ['recurringItems', 'Abonnements'],
    ['rules', 'Règles'],
  ]
  return kinds
    .map(([kind, label]) => ({ kind, count: preview[kind], label }))
    .filter(({ count }) => count > 0)
}

/** Typed names match whatever the case and spacing (iOS capitalises). */
export function sameName(typed: string, name: string): boolean {
  const normalize = (text: string) =>
    text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR')
  return normalize(typed) !== '' && normalize(typed) === normalize(name)
}

/** « Le mois clôturé garde ses chiffres. »; null without a closed month. */
export function closedMonthsWords(closedMonths: number): string | null {
  if (closedMonths <= 0) return null
  return closedMonths === 1
    ? 'Le mois clôturé garde ses chiffres.'
    : `Les ${new Intl.NumberFormat('fr-FR').format(closedMonths)} mois clôturés gardent leurs chiffres.`
}
