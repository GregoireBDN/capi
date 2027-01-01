import { type SaidAmounts, readAmounts } from '../reading/amount'
import { readNumber } from '../reading/number-words'
import { DRAFT_AMOUNT_MAX_CENTS } from './draft'

/** One letter for one letter, so that a place in one is a place in both. */
const plainLetter = (letter: string) => {
  const plain = letter.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return plain.length === letter.length ? plain : letter
}

const tidy = (text: string) =>
  text
    .normalize('NFC')
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim()

const WORDS = /[\p{L}\d]+/gu

/**
 * What is typed, read without its accents and cut as it was written: « pour
 * l’Été à Étretat » keeps « Étretat » once the summer is taken out.
 */
export class Said {
  private constructor(readonly text: string) {}

  static of(text: string): Said {
    return new Said(tidy(text))
  }

  /** Lower case, no accent, a space for each apostrophe and hyphen. */
  get plain(): string {
    return this.text
      .replace(/[^\x00-\x7f]/gu, plainLetter)
      .toLowerCase()
      .replace(/['’\-,;]/g, ' ')
  }

  says(pattern: RegExp): boolean {
    return pattern.test(this.plain)
  }

  /** What is left once the first match is taken out. */
  without(pattern: RegExp): Said {
    const found = pattern.exec(this.plain)
    return found ? this.cut(found.index, found.index + found[0].length) : this
  }

  /** Without a name, and the « à » before it: compared, never a pattern. */
  withoutName(name: string): Said {
    const [first] = Said.of(name).plain.match(WORDS) ?? []
    const words = [...this.plain.matchAll(WORDS)]
    const at = words.findIndex(([word]) => word === first)
    if (at < 0) return this
    const from = words.at(at - 1)?.[0] === 'a' && at > 0 ? at - 1 : at
    return this.cut(words[from].index, words[at].index + words[at][0].length)
  }

  private cut(from: number, to: number): Said {
    return Said.of(`${this.text.slice(0, from)} ${this.text.slice(to)}`)
  }
}

const NUMBER_WORD =
  '(?:un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|et)'
const EURO = '(?:€|(?:euros?|eur|balles?|e)\\b)'
const BEFORE =
  '(?:\\b(?:de|d|a|avec|environ|plutot|maximum|max|au plus|jusqu a|il (?:me |nous )?(?:faut|faudrait)|objectif(?: de)?) )*'
const WRITTEN = new RegExp(
  `${BEFORE}(?<![\\d.])\\d[\\d .]*(?:[.]\\d{1,2})?(?: \\d{1,2}(?= ?€))? ?(?:k\\b ?)?${EURO}(?: ?\\d{2}\\b)?`,
)
const SPOKEN = new RegExp(
  `${BEFORE}\\b(?:${NUMBER_WORD} )+${EURO}(?: ${NUMBER_WORD})*`,
)
const ALONE = new RegExp(`${BEFORE}\\b\\d[\\d .]*(?: ?k)?\\b`)
/** « Vacances, 2000 », « de 800 », never « un iPhone 17 ». */
const ALONE_BUT_CLEAR = new RegExp(
  `\\b(?:de|a|avec|max|maximum|objectif) \\d[\\d .]*(?: ?k)?\\b|\\b\\d[\\d .]{2,}$`,
)
/** After the amount: what it is for each month, or what it is at most. */
const AFTER =
  /\b(?:par|chaque|tous les|du) mois\b|\b(?:mensuel(?:lement|s|le|les)?|au total|en tout|maximum|max|pas plus|a peu pres|environ)\b/
const MONTHLY =
  /\b(?:(?:par|chaque|tous les) mois|mensuel(?:lement|s|le|les)?)\b/
const YEARLY = /\b(?:(?:par|chaque) an(?:nee)?|tous les ans|annuel\w*)\b/
const OTHER_RHYTHM =
  /\b(?:(?:par|chaque) (?:semaine|jour)|toutes les semaines|tous les jours)\b/

export interface SaidAmount {
  /** Exact cents; null when none is said, or none that can be kept. */
  readonly cents: number | null
  readonly isMonthly: boolean
  readonly rest: Said
}

const kept = ({ amount, max }: SaidAmounts): number | null => {
  const cents = amount ?? max
  return cents !== null && cents > 0 && cents <= DRAFT_AMOUNT_MAX_CENTS
    ? cents
    : null
}

/** « Deux mille », answered to « Combien ? » without its euros. */
function bareNumber(said: Said): number | null {
  const euros = readNumber(said.plain.split(' '))
  return euros === null ? null : kept(amountOf(euros * 100))
}
const amountOf = (amount: number): SaidAmounts => ({
  amount,
  min: null,
  max: null,
  rest: '',
})

/** « 2000 », which would be a year anywhere but where an amount is asked. */
function digitsSaid(said: Said): number | null {
  const found =
    /(?<![\d.,])(?<!\b(?:pour|en) (?=20[2-9]\d\b))(\d[\d ]*)(?:[.,](\d{1,2}))?(?![\d.,])/.exec(
      said.text.toLowerCase(),
    )
  if (!found) return null
  const [, euros, cents = ''] = found
  return kept(
    amountOf(
      Number(euros.replace(/ /g, '')) * 100 + Number(cents.padEnd(2, '0')),
    ),
  )
}

const yearToMonth = (cents: number) => Math.max(1, Math.round(cents / 12))

/**
 * The amount said, and what is left without it. Said for a year, it is what
 * it makes a month; for a week or a day, it is none: it is asked again.
 * Unless it was asked for, a number without « € » has to be a clear amount.
 */
export function takeAmount(said: Said, isAsked: boolean): SaidAmount {
  const bare = isAsked ? bareNumber(said) : null
  if (bare !== null) return { cents: bare, isMonthly: false, rest: Said.of('') }
  const isMonthly = said.says(MONTHLY)
  const isYearly = said.says(YEARLY)
  const read =
    kept(readAmounts(said.text)) ?? (isAsked ? digitsSaid(said) : null)
  const pattern = [WRITTEN, SPOKEN, isAsked ? ALONE : ALONE_BUT_CLEAR].find(
    (one) => said.says(one),
  )
  const rest = (pattern ? said.without(pattern) : said)
    .without(AFTER)
    .without(AFTER)
    .without(YEARLY)
    .without(OTHER_RHYTHM)
  if (!pattern || read === null || said.says(OTHER_RHYTHM))
    return { cents: null, isMonthly, rest }
  return {
    cents: isYearly ? yearToMonth(read) : read,
    isMonthly: isMonthly || isYearly,
    rest,
  }
}

/** What people say around an answer, and that changes nothing in it. */
const FILLERS =
  /\b(?:oui|ok|okay|d accord|non|alors|bon|ben|euh|finalement|plutot|disons|dis|mets|met|mettre|mettons|change|passe|ce sera|c est|ca|sera|serait|fait|on|va|dire|je|j|il|me|faut|faudrait|faudra|voudrais|veux|dirais|pense|pour|a|au|de|d|le|la|l|les|un|une|en|vers|avant|dans|ici|partir|des|et|environ|a peu pres|peu|pres|maximum|max|minimum|total|tout|par mois|chaque mois|euros?|s il te plait|s il vous plait|stp|svp|merci|budget|montant|date|objectif)\b/g

/** Nothing is left but what people say around an answer. */
export const isOnlyFiller = (said: Said): boolean =>
  said.plain
    .replace(FILLERS, ' ')
    .replace(/[^a-z\d]+/g, ' ')
    .trim() === ''
