import { foldForMatch } from '#/common/fold-for-match'
import { CATALOGUE } from './catalogue.gen'
import { COMMON } from './common'

/**
 * The shares and funds Capi knows by name (#1955): public reference data
 * kept with the code, so a name is searched without asking anyone. Written
 * by `scripts/securities-catalogue.mjs` from open lists.
 */
export interface CatalogueEntry {
  isin: string
  name: string
  ticker: string | null
}

interface Indexed extends CatalogueEntry {
  /** Its name and ticker, folded, as words to match the start of. */
  words: readonly string[]
  /** Its place among the most common ones; `NOT_COMMON` for the others. */
  rank: number
}

const NOT_COMMON = Number.MAX_SAFE_INTEGER

const linesOf = (list: string) => list.trim().split('\n')

function indexed(): Indexed[] {
  const entries = new Map<string, Indexed>()
  const read = (line: string, rank: number) => {
    const [isin, ticker, name] = line.split('|')
    if (entries.has(isin)) return
    entries.set(isin, {
      isin,
      name,
      ticker: ticker || null,
      words: foldForMatch(`${name} ${ticker}`).split(' '),
      rank,
    })
  }
  linesOf(COMMON).forEach(read)
  for (const line of linesOf(CATALOGUE)) read(line, NOT_COMMON)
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
  return catalogue()
    .filter((entry) => entry.rank !== NOT_COMMON)
    .sort((a, b) => a.rank - b.rank)
    .map(plain)
}

/** Fewer letters in a row would match about anything. */
const RUN_MIN = 3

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
    typed.every(
      (part) =>
        words.some((word) => word.startsWith(part)) ||
        isin.toLowerCase().startsWith(part),
    )
  )
}

/**
 * The entries whose name, ticker or ISIN holds every word typed, each from
 * its start: the one of that very ticker, then the common ones, then the
 * shortest names.
 */
export function searchCatalogue(text: string, limit: number): CatalogueEntry[] {
  const typed = foldForMatch(text).split(' ').filter(Boolean)
  if (typed.length === 0) return []
  const ticker = typed.join('')
  const exact = (entry: Indexed) =>
    entry.ticker?.toLowerCase() === ticker ? 0 : 1
  return catalogue()
    .filter((entry) => matchesSecurity(typed, entry.words, entry.isin))
    .sort(
      (a, b) =>
        exact(a) - exact(b) ||
        a.rank - b.rank ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name, 'fr'),
    )
    .slice(0, limit)
    .map(plain)
}
