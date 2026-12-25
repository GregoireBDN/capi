/**
 * An account's typed values (#420, #775), for the web and the phone: what
 * they are called by the account's kind, the editor's words, and « Mes
 * soldes ». Amounts are integer cents.
 */

import { isInvestmentType } from './accounts'
import { parseAmountToCents } from './amounts'
import { formatCents, formatWholeEuros } from './money'
import type { AccountKind } from './dashboard'
import { plural } from './plural'

/** What the values of an account are, which changes their words. */
export type ValueHistoryKind = 'values' | 'statements' | 'balances'

export const VALUE_HISTORY_WORDS: Record<
  ValueHistoryKind,
  {
    label: string
    one: string
    many: string
    none: string
    about: string
    add: string
    editLabel: string
  }
> = {
  values: {
    label: 'Historique des valeurs',
    one: 'valeur',
    many: 'valeurs',
    none: 'aucune',
    about: 'La valeur du compte à chaque relevé ou mise à jour.',
    add: 'Ajouter une valeur',
    editLabel: 'Modifier la valeur du',
  },
  balances: {
    label: 'Historique des soldes',
    one: 'solde',
    many: 'soldes',
    none: 'aucun',
    about: 'Le solde du compte à chaque mise à jour.',
    add: 'Ajouter un solde',
    editLabel: 'Modifier le solde du',
  },
  statements: {
    label: 'Soldes de relevés',
    one: 'solde',
    many: 'soldes',
    none: 'aucun',
    about:
      'Le solde indiqué sur un relevé, à sa date : il sert de point de départ quand les opérations n’ont pas de solde (historique saisi à la main).',
    add: 'Ajouter un solde de relevé',
    editLabel: 'Modifier le solde du',
  },
}

/**
 * What an account's typed values are: an investment's values, a meal-voucher
 * card's corrections, a « Solde seul » account's balances, a bank account's
 * statement balances. A crypto account's are computed every day, never typed
 * (#366), and a gift card has none (#941): null.
 */
export function valueHistoryKind(account: {
  type: AccountKind
  balanceOnly: boolean
}): ValueHistoryKind | null {
  if (account.type === 'crypto' || account.type === 'gift_card') return null
  if (account.balanceOnly) return 'balances'
  return isInvestmentType(account.type) || account.type === 'meal_voucher'
    ? 'values'
    : 'statements'
}

/** « 3 soldes », « aucune »: how many values an account has, in its words. */
export function valueHistorySummary(
  kind: ValueHistoryKind,
  count: number,
): string {
  const words = VALUE_HISTORY_WORDS[kind]
  return count === 0 ? words.none : plural(count, words.one, words.many)
}

/** The editor's words, for a value or a « Solde seul » balance. */
export const SNAPSHOT_WORDS = {
  value: {
    label: 'Valeur',
    add: 'Ajouter une valeur',
    remove: 'Supprimer cette valeur',
    removeTitle: 'Supprimer la valeur',
    removed: 'supprimée',
    description:
      'Valeur du compte en fin de journée, d’après un relevé ou votre espace client.',
    kind: 'euros',
  },
  balance: {
    label: 'Solde',
    add: 'Mettre à jour le solde',
    remove: 'Supprimer ce solde',
    removeTitle: 'Supprimer le solde',
    removed: 'supprimé',
    description: 'Le solde du compte, tel que votre banque l’affiche.',
    kind: 'signed',
  },
} as const

export type SnapshotWords = (typeof SNAPSHOT_WORDS)[keyof typeof SNAPSHOT_WORDS]

interface BalanceAccount {
  id: string
  balanceOnly: boolean
  archivedAt: string | null
}

/** The open « Solde seul » accounts (#775), in their order. */
export function balanceOnlyAccounts<TAccount extends BalanceAccount>(
  accounts: readonly TAccount[],
): TAccount[] {
  return accounts.filter(
    (account) => account.balanceOnly && account.archivedAt === null,
  )
}

/**
 * « Mes soldes »: the balances typed, one per account whose field holds
 * something; `cents` is null where what is typed is no amount. An empty
 * field, or a lone « - », is left out: that account keeps its balance.
 */
export function typedBalances<TAccount extends { id: string }>(
  accounts: readonly TAccount[],
  typed: Readonly<Record<string, string | undefined>>,
): { account: TAccount; cents: number | null }[] {
  return accounts.flatMap((account) => {
    const text = typed[account.id]?.trim() ?? ''
    if (text === '' || text === '-') return []
    return [{ account, cents: parseAmountToCents(text) }]
  })
}

/** What the rules read of a recorded value. */
export interface ValuePoint {
  date: string
  contributionsCents: number | null
  note: string | null
  source: string
}

/**
 * What each value says under its date, oldest first as given: where it
 * comes from (« Estimée », « D’après vos lignes »), the statement of the
 * lines of that day (#1281), the invested amount that counts where it
 * changed since the value before (#360), then its note. Null without any.
 */
export function valueNotes(
  snapshots: readonly ValuePoint[],
  with_: {
    /** The invested amount that counts at each date; none on a cash account. */
    invested?: ReadonlyMap<string, number | null>
    /** « 3 lignes · saisi », by the day of a statement of the lines. */
    statements?: ReadonlyMap<string, string>
    /** A phone's row: round amounts without their cents. */
    compact?: boolean
  } = {},
): (string | null)[] {
  const { invested, statements, compact = false } = with_
  const amount = (cents: number) =>
    compact && cents % 100 === 0 ? formatWholeEuros(cents) : formatCents(cents)
  const investedAt = (snapshot: ValuePoint) =>
    invested
      ? (invested.get(snapshot.date) ?? snapshot.contributionsCents)
      : null
  return snapshots.map((snapshot, index) => {
    const cents = investedAt(snapshot)
    const before = index > 0 ? investedAt(snapshots[index - 1]) : null
    const statement = statements?.get(snapshot.date)
    const parts = [
      snapshot.source === 'estimated' && 'Estimée',
      snapshot.source === 'computed' && !statement && 'D’après vos lignes',
      statement,
      cents !== null && cents !== before && `Investi ${amount(cents)}`,
      snapshot.note,
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' · ') : null
  })
}
