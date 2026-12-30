import type { Sentence } from './sentence'

/**
 * What people add to a figure and Capi has nowhere: a bank says neither
 * whether something was bought online nor for whom. Read first, so that
 * « mes achats sur internet » is not the Internet bill, then said to be
 * left out (#1711).
 */
const BESIDE: readonly RegExp[] = [
  /\b(?:en ligne|sur (?:internet|le net|le web)|par internet)\b/g,
  /\b(?:sans contact|en plusieurs fois|par (?:cheque|virement|prelevement))\b/g,
  /\b(?:a l etranger|en france|a l international|hors de france)\b/g,
  /\b(?:en semaine(?! derniere)|le (?:soir|matin|midi)|la nuit)\b/g,
  /\b(?:en famille|en couple|a deux|entre (?:amis|potes)|tout seul|toute seule)\b/g,
  /\b(?:(?:pour|au) (?:le )?(?:travail|boulot|taf)|professionnel(?:le)?s?|pros?|perso(?:s|nnel(?:le)?s?)?)\b/g,
  /\b(?:bio|halal|vegan|vegetariens?|japonais|chinois|italiens?|indiens?|libanais)\b/g,
]

/** Takes them out of a sentence, but for the words of the user's names. */
export function takeBeside(
  sentence: Sentence,
  names: ReadonlySet<string>,
): string[] {
  const found = BESIDE.flatMap((pattern) => sentence.left.match(pattern) ?? [])
  const beside = found.filter((said) => !names.has(said.split(' ').at(-1)!))
  for (const said of beside) sentence.takeWords(said)
  return beside
}
