import { foldForMatch } from '#/common/fold-for-match'
import { readAmount } from './amount'
import { CATEGORY_WORDS } from './category-words'
import { readName, type Named } from './names'
import { readPeriod, type QuestionPeriod } from './period'
import { readSought } from './sought'

/** A category of the user; `slug` when it is one of Capi's own. */
export interface NamedCategory extends Named {
  readonly slug: string | null
}

/** What the user has, by name: a question is read against it alone. */
export interface KnownNames {
  readonly categories: readonly NamedCategory[]
  readonly accounts: readonly Named[]
  readonly people: readonly Named[]
  readonly envelopes: readonly Named[]
}

/** What a question says besides its request. */
export interface QuestionDetails {
  /** Cents, never signed: « 12 € » says no direction. */
  readonly amount: number | null
  readonly period: QuestionPeriod | null
  readonly categoryId: string | null
  readonly accountId: string | null
  readonly personId: string | null
  readonly envelopeId: string | null
  /** What is left once all this is read: « Biocoop », « virement ». */
  readonly sought: string | null
  /** « en graphique », « sous forme de courbe ». */
  readonly chart: boolean
}

const CHART = /\b(?:graph\w*|courbes?|camemberts?|diagrammes?|histogrammes?)\b/

const idOf = (one: Named | null) => one?.id ?? null

/** Reads the amount, the days and the names a question gives. */
export function readDetails(
  question: string,
  known: KnownNames,
  today: string,
): QuestionDetails {
  const categories = known.categories.map((category) => ({
    ...category,
    also: category.slug ? CATEGORY_WORDS[category.slug] : undefined,
  }))
  return {
    amount: readAmount(question),
    period: readPeriod(question, today),
    categoryId: idOf(readName(question, categories)),
    accountId: idOf(readName(question, known.accounts)),
    personId: idOf(readName(question, known.people)),
    envelopeId: idOf(readName(question, known.envelopes)),
    sought: readSought(question),
    chart: CHART.test(foldForMatch(question)),
  }
}
