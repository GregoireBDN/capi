import type { Recognised } from '../recognise'
import { EXAM_PHRASES, type ExamPhrase } from './phrases'

export interface ExamScore {
  readonly asked: number
  /** Understood at the first try. */
  readonly first: number
  /** The right request is among those it would offer. */
  readonly offered: number
  /** It was sure of itself, and wrong: the worst case, a wrong figure. */
  readonly sureAndWrong: number
  readonly sure: number
  /** It answered, sure or likely: the others get the choices alone. */
  readonly answered: number
  readonly mistakes: readonly { phrase: ExamPhrase; got: Recognised }[]
}

/** Runs the exam on a way of understanding: by words, or by the engine. */
export function runExam(
  recognise: (question: string) => Recognised,
  phrases: readonly ExamPhrase[] = EXAM_PHRASES,
): ExamScore {
  const results = phrases.map((phrase) => ({
    phrase,
    got: recognise(phrase.text),
  }))
  const right = ({ phrase, got }: (typeof results)[number]) =>
    got.intent !== null && phrase.expected.includes(got.intent)
  const sure = ({ got }: (typeof results)[number]) => got.confidence === 'sure'
  return {
    asked: phrases.length,
    first: results.filter(right).length,
    offered: results.filter(({ phrase, got }) =>
      got.choices.some((intent) => phrase.expected.includes(intent)),
    ).length,
    sure: results.filter(sure).length,
    answered: results.filter(({ got }) => got.confidence !== 'lost').length,
    sureAndWrong: results.filter((one) => sure(one) && !right(one)).length,
    mistakes: results.filter((one) => !right(one)),
  }
}
