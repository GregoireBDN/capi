import { foldForMatch } from '#/common/fold-for-match'
import { CATALOGUE } from './catalogue.gen'
import { COMMON, KNOWN } from './common'

/**
 * The shares and funds Capi knows by name (#1955): public reference data
 * kept with the code, so a name is searched without asking anyone: a few
 * lines kept by hand, then what `scripts/securities-catalogue.mjs` reads in
 * the public register of the instruments traded in Europe.
 */
export interface CatalogueEntry {
  isin: string
  name: string
  ticker: string | null
}

/** What a security of the list is; an ETF is the only kind of fund it has. */
export const SECURITY_KINDS = ['share', 'etf'] as const
export type SecurityKind = (typeof SECURITY_KINDS)[number]

interface Indexed extends CatalogueEntry {
  kind: SecurityKind
  /** Its name and ticker, folded, as words to match the start of. */
  words: readonly string[]
}

const linesOf = (list: string) => list.trim().split('\n')

/** In the order they are found: offered, well known, then the most traded. */
function indexed(): Indexed[] {
  const entries = new Map<string, Indexed>()
  for (const line of [COMMON, KNOWN, CATALOGUE].flatMap(linesOf)) {
    const [isin, ticker, name, kind = ''] = line.split('|')
    if (entries.has(isin)) continue
    entries.set(isin, {
      isin,
      name,
      ticker: ticker || null,
      kind: kind ? 'etf' : 'share',
      words: foldForMatch(`${name} ${ticker} ${kind}`)
        .split(' ')
        .filter(Boolean),
    })
  }
  return [...entries.values()]
}

let entries: Indexed[] | undefined

/** Read on the first search, then kept: a few thousand short lines. */
const catalogue = () => (entries ??= indexed())

const plain = ({ isin, name, ticker }: Indexed): CatalogueEntry => ({
  isin,
  name,
  ticker,
})

let byIsin: Map<string, Indexed> | undefined

const listed = (isin: string): Indexed | undefined => {
  byIsin ??= new Map(catalogue().map((entry) => [entry.isin, entry]))
  return byIsin.get(isin)
}

/** A share or an ETF; null for one the list does not have. */
export const kindOf = (isin: string): SecurityKind | null =>
  listed(isin)?.kind ?? null

/**
 * A security with the ticker of the list while it has none of its own: it is
 * kept with its name alone when a user adds it.
 */
export function withTicker<T extends { isin: string; ticker: string | null }>(
  security: T,
): T {
  const ticker = security.ticker ?? listed(security.isin)?.ticker ?? null
  return { ...security, ticker }
}

let offers: CatalogueEntry[] | undefined

/**
 * The whole list as it is read before a word is typed: the ones offered and
 * the well known, then those of France, then the others.
 */
function offered(): CatalogueEntry[] {
  const known = linesOf(COMMON).length + linesOf(KNOWN).length
  const first = catalogue().slice(0, known)
  const rest = catalogue().slice(known)
  const french = ({ isin }: Indexed) => isin.startsWith('FR')
  return [
    ...first,
    ...rest.filter(french),
    ...rest.filter((entry) => !french(entry)),
  ].map(plain)
}

/** Fewer letters in a row would match about anything. */
const RUN_MIN = 3

/** Whether every word typed starts a word of `words`, or the ISIN. */
const startsWords = (
  typed: readonly string[],
  words: readonly string[],
  isin: string,
) =>
  typed.every(
    (part) =>
      words.some((word) => word.startsWith(part)) ||
      isin.toLowerCase().startsWith(part),
  )

/**
 * Whether every word typed starts a word of `words` (or the ISIN), or is
 * written without the spaces and signs of the name: « sp500 », « loreal ».
 */
export function matchesSecurity(
  typed: readonly string[],
  words: readonly string[],
  isin: string,
): boolean {
  const run = typed.join('')
  return (
    (run.length >= RUN_MIN && words.join('').includes(run)) ||
    startsWords(typed, words, isin)
  )
}

/**
 * The entries whose name, ticker or ISIN holds what is typed: the one of that
 * very ticker, then those with each word from its start, then those that only
 * hold its letters in a row; each time in the order of the list. Without a
 * text, the whole list, the most common first.
 */
export function searchCatalogue(text: string): CatalogueEntry[] {
  const typed = foldForMatch(text).split(' ').filter(Boolean)
  if (typed.length === 0) return (offers ??= offered())
  const ticker = typed.join('')
  const distance = ({ ticker: own, words, isin }: Indexed) => {
    if (own?.toLowerCase() === ticker) return 0
    return startsWords(typed, words, isin) ? 1 : 2
  }
  return catalogue()
    .filter((entry) => matchesSecurity(typed, entry.words, entry.isin))
    .map((entry) => ({ entry, far: distance(entry) }))
    .sort((a, b) => a.far - b.far)
    .map(({ entry }) => plain(entry))
}
