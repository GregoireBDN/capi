/**
 * An account's typed values (#420, #775), for the web and the phone: what
 * they are called by the account's kind, the editor's words, and « Mes
 * soldes ». Amounts are integer cents.
 */

import { walkSaves } from './badge-walk'
import { holdsTitles, isInvestmentType } from './accounts'
import { parseAmountToCents } from './amounts'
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
    /** On a new one's card (#1631), under the account's name. */
    gesture: 'Nouvelle valeur',
    remove: 'Supprimer cette valeur',
    named: 'la valeur',
    removed: 'supprimée',
    description:
      'Valeur du compte en fin de journée, d’après un relevé ou votre espace client.',
    kind: 'euros',
  },
  balance: {
    label: 'Solde',
    add: 'Mettre à jour le solde',
    gesture: 'Nouveau solde',
    remove: 'Supprimer ce solde',
    named: 'le solde',
    removed: 'supprimé',
    description: 'Le solde du compte, tel que votre banque l’affiche.',
    kind: 'signed',
  },
} as const

export type SnapshotWords = (typeof SNAPSHOT_WORDS)[keyof typeof SNAPSHOT_WORDS]

/**
 * Life insurance and employee savings values are typed by hand; a PEA's and
 * a compte-titres' come from their titles (#1955), crypto values from
 * holdings × price, cash balances from imports.
 */
export const isValuedByHand = (type: AccountKind): boolean =>
  isInvestmentType(type) && type !== 'crypto' && !holdsTitles(type)

/** What « À faire » asks for (#1868): « Mes soldes » or « Mes placements ». */
export type AmountsAsked = 'solde' | 'valeur'

/** The accounts whose balance or value is older than a month. */
export const accountsDue = <
  TAccount extends {
    type: AccountKind
    group: string
    balanceOnly: boolean
    stale: boolean
  },
>(
  what: AmountsAsked,
  accounts: readonly TAccount[],
): TAccount[] =>
  accounts.filter(
    ({ type, group, balanceOnly, stale }) =>
      stale &&
      (what === 'solde'
        ? balanceOnly
        : group === 'investments' && isValuedByHand(type)),
  )

/** The PEA and compte-titres whose prices are old: looked at on their page. */
export const titlesDue = <
  TAccount extends { type: AccountKind; stale: boolean },
>(
  accounts: readonly TAccount[],
): TAccount[] =>
  accounts.filter(({ type, stale }) => stale && holdsTitles(type))

/** What a PEA or a compte-titres due says, and the key to its page. */
export const TITLES_DUE = {
  sub: 'Prix à mettre à jour',
  open: 'Voir ses titres',
} as const

/**
 * An old value on its account's page (#1990, the owner: few words, easy to
 * read): what to bring up to date, or that it is late when nothing is typed
 * there by hand. Its day is already beside the figure.
 */
export function dueText(type: AccountKind, byHand: boolean): string {
  const what = holdsTitles(type)
    ? 'Prix'
    : type === 'crypto'
      ? 'Cours'
      : 'Valeur'
  return `${what} ${byHand ? 'à mettre' : 'pas'} à jour`
}

/**
 * What a value of the past gives up (#1955: in a PEA or a compte-titres it
 * is never typed over): itself when it was typed, the statement it comes
 * from, or nothing when Capi worked it out.
 */
export function valueRemoval(
  source: string,
  fromStatement: boolean,
): 'value' | 'statement' | null {
  if (source === 'typed') return 'value'
  return fromStatement ? 'statement' : null
}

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

/** Under the account's name on « Mes soldes »: what the figure is. */
export const TODAY_BALANCE = 'Solde d’aujourd’hui'
/** In its place while the figure is below zero. */
export const OVERDRAWN = 'À découvert'

/**
 * « Mes soldes » asks for one account at a time (#1635): whether its key saves
 * on this one (the last, or all the others typed) or goes to the next. An
 * account passed over keeps its balance.
 */
export function savesBalancesAt<TAccount extends { id: string }>(
  accounts: readonly TAccount[],
  typed: Readonly<Record<string, string | undefined>>,
  index: number,
): boolean {
  return walkSaves(
    accounts.map(({ id }) => id),
    new Set(typedBalances(accounts, typed).map((e) => e.account.id)),
    index,
  )
}
