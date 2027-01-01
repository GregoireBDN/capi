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

interface Indexed extends CatalogueEntry {
  /** Its name and ticker, folded, as words to match the start of. */
  words: readonly string[]
}

const linesOf = (list: string) => list.trim().split('\n')

/** In the order they are found: offered, well known, then the most traded. */
function indexed(): Indexed[] {
  const entries = new Map<string, Indexed>()
  for (const line of [COMMON, KNOWN, CATALOGUE].flatMap(linesOf)) {
    const [isin, ticker, name] = line.split('|')
    if (entries.has(isin)) continue
    entries.set(isin, {
      isin,
      name,
      ticker: ticker || null,
      words: foldForMatch(`${name} ${ticker}`).split(' '),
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

let tickers: Map<string, string | null> | undefined

/**
 * A security with the ticker of the list while it has none of its own: it is
 * kept with its name alone when a user adds it.
 */
export function withTicker<T extends { isin: string; ticker: string | null }>(
  security: T,
): T {
  tickers ??= new Map(catalogue().map(({ isin, ticker }) => [isin, ticker]))
  const ticker = security.ticker ?? tickers.get(security.isin) ?? null
  return { ...security, ticker }
}

/** What is offered before anything is typed, the most common first. */
export function commonSecurities(): CatalogueEntry[] {
  return catalogue().slice(0, linesOf(COMMON).length).map(plain)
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
 * hold its letters in a row; each time in the order of the list.
 */
export function searchCatalogue(text: string, limit: number): CatalogueEntry[] {
  const typed = foldForMatch(text).split(' ').filter(Boolean)
  if (typed.length === 0) return []
  const ticker = typed.join('')
  const distance = ({ ticker: own, words, isin }: Indexed) => {
    if (own?.toLowerCase() === ticker) return 0
    return startsWords(typed, words, isin) ? 1 : 2
  }
  return catalogue()
    .filter((entry) => matchesSecurity(typed, entry.words, entry.isin))
    .map((entry) => ({ entry, far: distance(entry) }))
    .sort((a, b) => a.far - b.far)
    .slice(0, limit)
    .map(({ entry }) => plain(entry))
}
