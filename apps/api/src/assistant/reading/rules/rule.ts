import type { AccountType } from '#/database/schema'
import type { IntentId } from '../../intents'
import type { QuestionWords } from '../details'

/** A question's words, and whether all there is on them is asked. */
export interface BroadWords extends QuestionWords {
  readonly broad: boolean
}

/** What a rule looks at: the question's words, and the names it says. */
export interface RuleWords extends BroadWords {
  /** The type of the account said, whether one or all of them. */
  readonly typeSaid: AccountType | null
  /** What is said is something they subscribe to. */
  readonly isSubscription: boolean
  /** What is said is a shop they went to, not a word of nowhere. */
  readonly isShop: boolean
  /** It is about the cars of « Voitures », or one of them. */
  readonly isOfCars: boolean
  /** It names something of the user's, or a word looked for. */
  readonly namesOne: boolean
}

export type When = (said: RuleWords) => boolean

export interface Rule {
  readonly intent: IntentId
  readonly when: When
  /**
   * It only names a thing (« et les restos ? »): after another question, the
   * request stays the one before.
   */
  readonly bare?: boolean
}

export const says =
  (pattern: RegExp): When =>
  ({ text }) =>
    pattern.test(text)

/** The same without the days, the account and the shop, already read. */
export const leaves =
  (pattern: RegExp): When =>
  ({ left }) =>
    pattern.test(left)

/**
 * Asked, not told: « combien », « quand », « est-ce que »; but « range tout
 * ce qui vient de Decathlon » is told.
 */
const ASKS =
  /\b(?:combien|quels?|quelles?|quand|est ce|qu est ce|pourquoi|(?<!\btout ce )qui|quoi|ou est|depuis quand)\b/

/** « Tu peux ajouter un café ? » is an order all the same. */
const POLITE = /\b(?:peux tu|tu peux|pou(?:vez|rriez|rrais)|possible de)\b/

/** « Ajoute », « Léa m’a rendu 20 € »: told, never asked. */
export const told =
  (pattern: RegExp): When =>
  ({ text, asked }) =>
    !ASKS.test(text) && (!asked || POLITE.test(text)) && pattern.test(text)

export const both =
  (...rules: readonly When[]): When =>
  (said) =>
    rules.every((rule) => rule(said))

export const either =
  (...rules: readonly When[]): When =>
  (said) =>
    rules.some((rule) => rule(said))

export const never =
  (rule: When): When =>
  (said) =>
    !rule(said)

/** « Des infos sur… »: all there is on it. */
export const isBroad: When = ({ broad }) => broad
export const hasAmount: When = ({ amount }) => amount !== null
export const hasRange: When = ({ minCents, maxCents }) =>
  minCents !== null || maxCents !== null
export const hasPerson: When = ({ personId }) => personId !== null
export const hasEnvelope: When = ({ envelopeId }) => envelopeId !== null
/**
 * Under either of its two names, never « j’ai réservé un hôtel », or as
 * people call one: « ma cagnotte », « mes projets d’épargne ».
 */
export const saysEnvelope = says(
  /\b(?:enveloppes?|reserves|(?:ma|la|les|une|cette|quelle|en) reserve|cagnottes?|tirelires?|(?:projets?|objectifs?) d epargne)\b/,
)
export const hasCategory: When = ({ categoryId }) => categoryId !== null
export const hasShop: When = ({ sought }) => sought !== null
export const hasAccount: When = ({ typeSaid }) => typeSaid !== null
export const hasPeriod: When = ({ periods }) => periods.length > 0
/** « C’est quoi ce prélèvement », « débité deux fois »: a row to look at. */
const STRANGE = says(
  /\b(?:c est quoi (?:ce|cet|cette|ces) (?:prelevements?|debits?|paiements?|virements?|depenses?|operations?|achats?|retraits?|transactions?|montants?|trucs?)|(?:reconna\w+|connais) pas|comprends pas (?:ce|cet|cette|ces)|(?:debite|preleve|paye|facture|compte)\w* (?:deux|2) fois|en double|doublons?)\b/,
)
export const isStrange: When = (said) =>
  STRANGE(said) ||
  (hasAmount(said) && /\bc est quoi (?:les?|la)\b/.test(said.text))
