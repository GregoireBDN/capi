import { sameWord, wordsOf } from './names'
import { spellOut } from './spelling'
import { typosBetween } from './typos'

/** The small words that come before a day, an account, or anything else. */
export const LEADS = {
  period:
    /(?:^| )((?:(?:(?:au|du|le|pour le|sur le) mois de?|fin|debut|mi|en|au|de|d|du|le|la|les|l|pour|pendant|sur|dans) )+)$/,
  account: /(?:^| )((?:(?:ma|mon|mes|la|le|les|l|ce|cette|deux|trois) )+)$/,
  /** What it is called alone: « la salle », of « à la salle ». */
  thing: /(?:^| )((?:(?:la|le|les|l|ma|mon|mes|un|une) )+)$/,
  other:
    /(?:^| )((?:(?:en|a|au|aux|avec|chez|pour|de|du|des|d|sur|dans|par|la|le|les|l|ma|mon|mes|un|une) )+)$/,
} as const

/** « Ce mois-**ci** ». */
const TAIL = /^(?:ci|la)$/

interface Word {
  readonly from: number
  readonly to: number
  /** What it is read as, one word or more: « jai » is « j ai ». */
  readonly read: readonly string[]
}

const NO_NAMES: ReadonlySet<string> = new Set()
const LONG_ENOUGH = 3

const isSame = (typed: string, said: string) =>
  typed === said ||
  (Math.min(typed.length, said.length) >= LONG_ENOUGH &&
    typosBetween(typed, said) <= 1)

/** A question as it was typed: finds back the words something was read in. */
export class Typed {
  private readonly words: readonly Word[]

  constructor(private readonly question: string) {
    this.words = [...question.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map(
      ({ 0: word, index }) => ({
        from: index,
        to: index + word.length,
        read: spellOut(word, NO_NAMES).split(' '),
      }),
    )
  }

  /** « Ma carte resto » for « carte resto »; `null` when it is not there. */
  find(said: string, lead: RegExp): string | null {
    const wanted = said.split(' ').filter(Boolean)
    if (wanted.length === 0) return null
    const all = this.words.flatMap(({ read }, at) =>
      read.map((word) => ({ word, at })),
    )
    const first = all.findIndex((_, start) =>
      wanted.every((word, next) => {
        const typed = all[start + next]
        return typed !== undefined && isSame(typed.word, word)
      }),
    )
    if (first === -1) return null
    return this.between(all[first].at, all[first + wanted.length - 1].at, lead)
  }

  /** The words that say one of these names: « Léa », « courses ». */
  naming(names: readonly string[], lead: RegExp): string | null {
    const known = names
      .flatMap(wordsOf)
      .filter((one) => !LEADS.other.test(`${one} `))
    const isNamed = ({ read }: Word) =>
      wordsOf(read.join(' ')).some((said) =>
        known.some((word) => sameWord(said, word)),
      )
    const first = this.words.findIndex(isNamed)
    if (first === -1) return null
    const run = this.words.slice(first).findIndex((word) => !isNamed(word))
    const last = run === -1 ? this.words.length : first + run
    return this.between(first, last - 1, lead)
  }

  private between(first: number, last: number, lead: RegExp): string {
    const before = this.words.slice(0, first).map(({ read }) => read.join(' '))
    const small =
      lead
        .exec(`${before.join(' ')} `)?.[1]
        .trim()
        .split(' ') ?? []
    const start = this.words[first - small.length].from
    const next = this.words.at(last + 1)
    const end = next && TAIL.test(next.read[0]) ? next : this.words[last]
    return this.question.slice(start, end.to)
  }
}
