import { LESS_THAN_EARNED } from './measure'
import type { Sentence } from './sentence'

/** « Quelle part de mon salaire part en loyer »: spent, not earned. */
export const PART_OF_PAY =
  /\b(?:part|pourcentage|pourcent|proportion)\b.*\b(?:part|partent|passe|passent|va|vont|file)\b (?:en|dans|pour|a|au|aux)\b/

/** « De mon salaire », when the question is about what is done with it. */
const PAY = /\b(?:de |que )?(?:mon|ma|mes|le|les) (?:salaires?|revenus?)\b/
/** « Aide-moi à… »: none of the « Aides » that a State pays. */
const HELP_ME = /\baide[rz]? (?:moi|nous)\b|\b(?:m|nous) aider\b/

/**
 * Takes out what is said around a question and names nothing: read as a
 * category, it would hide the one that is asked.
 */
export function takeSaidAround(sentence: Sentence): void {
  sentence.take(HELP_ME)
  if (sentence.has(PART_OF_PAY) || sentence.has(LESS_THAN_EARNED))
    sentence.take(PAY)
}
