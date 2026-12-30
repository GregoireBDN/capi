import { HIDDEN_AMOUNT } from './discreet'
import { USAGE_SCREENS } from './usage'

/**
 * What a tester's picture of a page may show (#1686, #1687): the layout and
 * Capi's own words, never an amount nor a name of theirs. The web and the
 * phone app cover the texts of the page with the same rules, just for the
 * picture.
 *
 * Refused by default: every figure is covered but a date, a time, a
 * percentage or a count, and every text that repeats one of the names the
 * page got from the API. A word too many covered costs nothing; the tester
 * sees the picture before it leaves, and covers the rest by finger.
 */

/** Keys of the API's answers that hold a text of the user's or their bank's. */
const NAMED =
  /(name|label|labels|note|notes|title|merchant|employer|email|institution|pattern|text|wallet|card|location|asset|symbol|ticker|provider|reason|word)$/i
/** A category is Capi's own word or close to it: it says where one is. */
const CATEGORY = /^category/i
/** « cic_csv », « 2026-12 », an id: a code of the API, never a text. */
const CODE = /^[a-z\d_.:/+-]*$/
const MIN_LETTERS = 3

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

const KEPT: ReadonlySet<string> = new Set(
  Object.values(USAGE_SCREENS).map(plain),
)

export interface CoveredNames {
  /** Whole names, `plain`: a piece of one is covered too. */
  names: readonly string[]
  /** Any other text of the answers, a note under a new key included. */
  said: readonly string[]
  /** Categories and page names: shown as they are. */
  kept: ReadonlySet<string>
}

/** The names held by what the page got from the API, however deep. */
export function namesIn(answers: readonly unknown[]): CoveredNames {
  const names = new Set<string>()
  const said = new Set<string>()
  const kept = new Set(KEPT)
  const seen = new Set<object>()

  const keep = (key: string, value: string, category: boolean) => {
    const word = plain(value)
    if (category) kept.add(word)
    else if (word.length < MIN_LETTERS) return
    else if (NAMED.test(key)) names.add(word)
    else if (!CODE.test(value)) said.add(word)
  }
  const read = (value: unknown, key: string, inCategory: boolean): void => {
    if (typeof value === 'string') return keep(key, value, inCategory)
    if (value === null || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) read(item, key, inCategory)
      return
    }
    // Only a category has a slug, with its name and its groups.
    const category = 'slug' in value
    for (const [name, held] of Object.entries(value))
      read(held, name, category || CATEGORY.test(name))
  }
  for (const answer of answers) read(answer, '', false)
  const theirs = (words: ReadonlySet<string>) =>
    [...words].filter((word) => !kept.has(word))
  return { names: theirs(names), said: theirs(said), kept }
}

const MONTH =
  '(?:janv(?:ier)?|févr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|août|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|déc(?:embre)?)\\.?'
const SPACE = '[\\s\\u00a0\\u202f]'
/** Figures that say when, how much of a whole or how many. */
const SHOWN = [
  `(?:\\d{1,2}(?:er)?${SPACE}?–${SPACE}?)?\\d{1,2}(?:er)?${SPACE}${MONTH}(?:${SPACE}20\\d\\d)?`,
  `${MONTH}${SPACE}20\\d\\d`,
  '\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?',
  '\\d{1,2}[:h]\\d{2}(?!\\d)',
  `\\d+(?:,\\d+)?${SPACE}?%`,
  `\\d{1,3}${SPACE}(?:jours?|j|mois|ans?|semaines?|opérations?|comptes?|documents?)(?!\\p{L})`,
].join('|')
const FIGURE = `[−+-]?\\d(?:[\\d.,]|${SPACE}(?=\\d))*(?:${SPACE}?[km]?€)?`
const FIGURES = new RegExp(`(?<![\\p{L}\\d])(?:${SHOWN})|${FIGURE}`, 'giu')
const IS_SHOWN = new RegExp(`^(?:${SHOWN})$`, 'iu')

/** « deux mille euros »: a cheque says its amount in words. */
const SPELLED =
  /(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|millions?)\s+(?:d.)?(?:euros?|centimes?)(?!\p{L})/iu
/** « AL » on a disc: someone's or a shop's initials. */
const INITIALS = /^\s*\p{Lu}{1,2}\s*$/u

/** Whether `text` repeats one of the names, or is a piece of one. */
function saysName(text: string, { names, said, kept }: CoveredNames): boolean {
  const words = plain(text)
  if (words.length < MIN_LETTERS || kept.has(words)) return false
  const framed = ` ${words} `
  const repeats = (name: string) => framed.includes(` ${name} `)
  return (
    said.some(repeats) ||
    names.some(
      (name) =>
        repeats(name) ||
        (words.length > MIN_LETTERS && ` ${name} `.includes(framed)),
    )
  )
}

/** The text as the picture shows it: `HIDDEN_AMOUNT` wherever it is covered. */
export function coveredText(text: string, names: CoveredNames): string {
  if (!text.trim()) return text
  if (INITIALS.test(text) || SPELLED.test(text) || saysName(text, names))
    return HIDDEN_AMOUNT
  return text.replace(FIGURES, (figure) =>
    IS_SHOWN.test(figure) ? figure : HIDDEN_AMOUNT,
  )
}
