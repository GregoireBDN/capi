import type { BankLogo } from './bank-logos'
import { shortName } from './positions'
import { TITLE_MARKS } from './title-marks.gen'

/**
 * The logo of a share or a fund (#1955): Capi carries it itself, so nobody
 * learns what a user holds. A share has the one of its company, named by its
 * ISIN and never by its name (two companies may share one); a fund has the
 * one of the house that makes it, which its name starts with. Any other
 * keeps its first letter.
 */
export type TitleLogo =
  /** Drawn by `scripts/title-logos.mjs`: `titles/<slug>.svg`. */
  | { from: 'mark'; slug: string }
  /** Kept by hand, its source in `SOURCES.md` beside it: `titles/<slug>.png`. */
  | { from: 'picture'; slug: TitlePicture }
  /** A bank that is on the stock exchange: `banks/<slug>.png`. */
  | { from: 'bank'; slug: BankLogo }

/** The shares whose company has a picture, by ISIN. */
const PICTURES = {
  FR0000120073: 'air-liquide',
  FR0010220475: 'alstom',
  US0231351067: 'amazon',
  LU1598757687: 'arcelormittal',
  NL0010273215: 'asml',
  FR0000120628: 'axa',
  FR0000125338: 'capgemini',
  FR0010208488: 'engie',
  FR0000120321: 'loreal',
  FR0000121014: 'lvmh',
  US5949181045: 'microsoft',
  FR0000073272: 'safran',
  FR0000120578: 'sanofi',
  NL00150001Q9: 'stellantis',
  FR0000121329: 'thales',
  FR0000124141: 'veolia',
  FR0000125486: 'vinci',
} as const

export type TitlePicture = (typeof PICTURES)[keyof typeof PICTURES]

const BANKS: Readonly<Record<string, BankLogo>> = {
  FR0000131104: 'bnp',
  FR0000045072: 'credit-agricole',
  FR0000130809: 'societe-generale',
}

/** The houses that make funds, as the names of their funds start. */
const HOUSES: readonly (readonly [string, TitleLogo])[] = [
  ['bnp paribas easy', { from: 'bank', slug: 'bnp' }],
  ['hsbc', { from: 'mark', slug: 'hsbc' }],
  ['goldman sachs', { from: 'mark', slug: 'goldmansachs' }],
  ['axa im', { from: 'picture', slug: 'axa' }],
]

export function titleLogo({
  isin,
  name,
}: {
  isin: string
  name: string
}): TitleLogo | null {
  const mark = TITLE_MARKS[isin] as string | undefined
  if (mark) return { from: 'mark', slug: mark }
  const picture = (PICTURES as Readonly<Record<string, TitlePicture>>)[isin] as
    | TitlePicture
    | undefined
  if (picture) return { from: 'picture', slug: picture }
  const bank = BANKS[isin] as BankLogo | undefined
  if (bank) return { from: 'bank', slug: bank }
  const start = name.toLowerCase()
  return HOUSES.find(([house]) => start.startsWith(`${house} `))?.[1] ?? null
}

/** « ETF Monde » → « M »: what stands for a title without a logo. */
export const titleLetter = (name: string): string =>
  (shortName(name).replace(/^etf\s+/i, '').charAt(0) || '?').toUpperCase()
