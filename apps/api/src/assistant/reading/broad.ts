import { foldForMatch } from '#/common/fold-for-match'

/**
 * What asks for all there is on something, and says nothing of what: « des
 * infos sur mes restos », « parle-moi de novembre », « comment vont mes
 * finances ». Read on folded words, one space between two.
 */
const ASKS_ALL = [
  // « Tu peux me donner des infos sur », « tu as des nouvelles de ».
  /^(?:(?:et|dis|stp|bonjour|salut|hey|alors|tu|vous|je|j|on|est ce que|peux|pouvez|pourrais|pourriez|as|avez|veux|voudrais|aimerais|cherche|il|me|m|faut|moi|nous|donner?|donnez|avoir|voir|montrer?|affiche|toutes|quelques|plus|des|de|d|les|l|un|une|petit|petite|peu) )*(?:infos?|informations?|renseignements?|nouvelles|stats?|statistiques|apercu|vue d ensemble)\b(?: (?:generales?|completes?|utiles?))?(?: (?:sur|a propos|au sujet|concernant))?/,
  // « Parle-moi de », « présente-moi ».
  /^(?:(?:et|stp|tu|vous|peux|pouvez|pourrais|pourriez|me|m) )*(?:parler?|parlez|raconter?|racontez|presenter?|presentez|decris)(?: moi| nous)?(?: un peu)?\b/,
  // « Dis-moi tout sur », « je veux tout savoir sur ».
  /^(?:(?:et|stp|tu|vous|peux|pouvez|pourrais|pourriez|je|j|veux|voudrais|aimerais|en|me|m|dis|dire|donner?|montrer?|savoir|moi) )*(?:tout|plus)(?: savoir| connaitre| dire)? sur\b/,
  // « Que sais-tu sur », « qu’est-ce que tu peux me dire de ».
  /^(?:et )?(?:que|qu est ce que|dis moi ce que)(?: tu| vous)? (?:sais|savez|peux|pouvez)(?: tu| vous)?(?: me| nous)?(?: dire)?(?: sur\b|(?= (?:de|du|des|d)\b))/,
  // « Fais le point sur », « on fait un point ».
  /^(?:(?:et|stp|on|tu|vous|peux|pouvez|pourrais|pourriez|me|m) )*(?:fais|fait|faites|faire)(?: moi)? (?:le|un)(?: petit)? (?:point|topo|tour)(?: complet| rapide| d ensemble)?(?: sur)?\b/,
  // « Comment vont mes finances », never « comment va évoluer ».
  /^(?:et )?comment (?:va|vont|se portent?)(?= (?:mon|ma|mes|le|la|les|l)\b)/,
] as const

/** « … **de** novembre »: it only leads to the thing. */
const LEADS_TO = /^(?:de|du|des|d|pour|a|au|aux)$/

const WORD = /[^\s'’,;:!?.()«»"-]+/g

/** What is asked for, once what asks for it is taken out. */
export interface Broad {
  readonly question: string
  /** All there is on it, not one figure. */
  readonly broad: boolean
}

/** « Des infos sur mes restos » is « mes restos », all there is on them. */
export function takeBroad(question: string): Broad {
  const words = [...question.matchAll(WORD)]
  const folded = words.map(([word]) => foldForMatch(word))
  const text = folded.join(' ')
  const lead = ASKS_ALL.map((pattern) => pattern.exec(text)).find(Boolean)
  if (!lead) return { question, broad: false }
  let taken = lead[0].trim().split(' ').length
  while (LEADS_TO.test(folded[taken] ?? '')) taken += 1
  const rest = words.at(taken)
  return {
    question: rest && taken < words.length ? question.slice(rest.index) : '',
    broad: true,
  }
}
