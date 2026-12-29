/**
 * The top of Relevés (#1650, the owner's « L'année dans la carte »,
 * 2026-12-29) and the state of each account under it, for the web and the
 * phone. Months are `YYYY-MM` strings.
 */

import { formatMonth } from './calendar'
import { plural } from './plural'
import { coverageMonths, missingMonths } from './statements'
import type { AccountImports } from './statements'

/** A month of the year, every account together. */
export interface StatementMonth {
  month: string
  operations: number
}

export interface YearBar {
  month: string
  /** « Novembre ». */
  name: string
  /** Every operation of the month: the big figure while it is touched. */
  operations: number
  /** Under that figure: « opérations en novembre ». */
  words: string
  /** How tall it is, 0 to 1: the fullest month of the year is 1. */
  share: number
}

/** The bars of the year, oldest first; none when no month has anything. */
export function yearBars(months: readonly StatementMonth[]): YearBar[] {
  const most = Math.max(0, ...months.map(({ operations }) => operations))
  if (most === 0) return []
  return months.map(({ month, operations }) => {
    const name = formatMonth(month).replace(/\s\d{4}$/, '')
    return {
      month,
      name,
      operations,
      words: `${operations > 1 ? 'opérations' : 'opération'} en ${name.toLowerCase()}`,
      share: operations / most,
    }
  })
}

/** The bar in full blue before any is touched: the last month with something. */
export const firstShownBar = (bars: readonly YearBar[]): number =>
  bars.reduce((shown, { share }, index) => (share > 0 ? index : shown), 0)

/** Let go, the month stays this long, so that a tap can be read. */
export const YEAR_BAR_STAYS_MS = 1500

/** The bar under a finger `x` along `width`, kept inside the year. */
export function barAt(x: number, width: number, count: number): number {
  if (width <= 0) return 0
  return Math.min(count - 1, Math.max(0, Math.floor((x / width) * count)))
}

/** How much of Capi's blue is in a bar, in percent; the one named is full. */
export const YEAR_BAR_TINT = 34

export interface AccountState {
  /** Under the account's name. */
  words: string
  /** `late` in amber, `good` with a tick. */
  tone: 'good' | 'late' | 'none'
  /** A statement would settle it: « Ajouter » on its card. */
  asks: boolean
}

/** « Août manque », « Mars et juin manquent », « 3 mois manquent ». */
function missingWords([first, second, ...others]: readonly string[]): string {
  if (others.length > 0) return `${others.length + 2} mois manquent`
  const words = second ? `${first} et ${second} manquent` : `${first} manque`
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * What an account's card says, the first that applies: a preview left
 * halfway (it may hold what is missing), the months missing, the days where
 * the balances do not follow on (`gaps`), else « À jour ». `today` is
 * Europe/Paris's day.
 */
export function accountState(
  { imports }: Pick<AccountImports, 'imports'>,
  today: string,
  gaps: number,
): AccountState {
  if (imports.some(({ status }) => status === 'pending'))
    return { words: 'Relevé à vérifier', tone: 'late', asks: false }
  if (imports.length === 0)
    return { words: 'Aucun relevé', tone: 'none', asks: true }
  const missing = missingMonths(coverageMonths(imports, today))
  if (missing.length > 0)
    return { words: missingWords(missing), tone: 'late', asks: true }
  if (gaps > 0)
    return {
      words: plural(gaps, 'écart de solde', 'écarts de solde'),
      tone: 'late',
      asks: false,
    }
  return { words: 'À jour', tone: 'good', asks: false }
}

/** The bank the accounts are all at, to name it on the card; else null. */
export function onlyBank(
  accounts: readonly { institution: string | null }[],
): string | null {
  const banks = new Set(accounts.map(({ institution }) => institution))
  const [bank] = banks
  return banks.size === 1 ? (bank ?? null) : null
}
