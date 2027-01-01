import { divideIntHalfEven } from '#/common/decimal'
import { basisPointsOf } from '#/common/shares'
import { capital } from '../answers/answer'
import { MONTH_NAMES } from '../reading/period'
import { WHOLE_BPS } from './draft'
import { takeDue } from './due'
import { cleanName } from './envelope-name'
import { Said, takeAmount } from './said'

/** What is said of an operation, a sharing, a repayment (#1929). */

const DAY = new RegExp(
  String.raw`\b(?:avant hier|hier(?: matin| soir)?|aujourd hui|ce (?:matin|midi|soir)|cet apres midi|(?:le )?\d{1,2}(?:er)? (?:${MONTH_NAMES.join('|')})(?: 20\d\d)?|(?:le )?\d{1,2}/\d{1,2}(?:/\d{2,4})?|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: dernier| passe)?)\b`,
)
/** « J’ai payé », « ajoute une dépense de »: up to what it was for. */
const UP_TO_IT =
  /^.*?\b(?:(?:j ai|on a|ai) (?:paye|depense|achete|pris|recu|touche|gagne|mis|fait|vendu|avance)|partag\w*|ajout\w*|not(?:e|er|ez)|sais\w*|enregistr\w*|achat|paye|depense)\b(?: moi)?/
const WHAT_IT_IS =
  /\b(?:une?|ma|mon|cette|ce)? ?(?:nouvel(?:le)? )?(?:depenses?|operations?|achats?|paiements?|revenus?|transactions?)\b/
/** « Avec ma carte resto », « sur mon livret », « avec Léa ». */
const WITH = /\b(?:avec|sur|depuis|par|en (?:liquide|especes|cb|carte))\b.*$/
const LABEL = /^\p{L}[\p{L}'’ -]+$/u
/** Longer than this, it is a sentence and no label. */
const LABEL_WORDS = 3
const NO_LABEL =
  /^(?:trucs?|choses?|ca|cela|quelque chose|moi|nous|tout|plus|total|argent|sous|centimes?)$/

/** « Note 12 € de parking hier »: « Parking ». */
export function readLabel(question: string): string | null {
  const rest = takeAmount(Said.of(question).without(DAY), true)
    .rest.without(UP_TO_IT)
    .without(WHAT_IT_IS)
    .without(WITH)
  const name = cleanName(rest)
  if (!name || !LABEL.test(name) || name.split(' ').length > LABEL_WORDS)
    return null
  return Said.of(name).says(NO_LABEL) ? null : capital(name)
}

const TO_COME = /\b(?:demain|apres demain|prochaine?|la semaine prochaine)\b/

/** « Demain », « le mois prochain »: not paid yet. */
export const isToCome = (said: Said, today: string): boolean =>
  said.says(TO_COME) || Boolean(takeDue(said, today)?.date)

const RECEIVED =
  /\b(?:(?:j ai|on a|ai|m a) (?:recu|touche|gagne|encaisse|vendu)|recu|encaisse|(?:un|des|mon|nouveau) revenus?|(?:une|ma) prime|(?:mon|le) salaire)\b/
export const isReceived = (said: Said): boolean => said.says(RECEIVED)

/** « Hugo a payé 40 € pour moi », « je dois 20 € à Hugo ». */
const PAID_FOR_ME =
  /(?<!\b(?:j|on|que j) )\b(?:a|ont) (?:paye|avance|regle)\b.*\b(?:pour (?:moi|nous)|ma part)\b|\bm (?:a|ont) (?:avance|invite|paye)\b/
const I_OWE = /\bje (?:lui |leur |te )?dois\b/
export const isOwedByMe = (said: Said): boolean =>
  said.says(PAID_FOR_ME) || said.says(I_OWE)

const SHARES =
  /\b(?:partag\w+|divis\w+|moitie|50 50|en deux|a deux|(?:me|nous) doit)\b/
export const isSharing = (said: Said): boolean => said.says(SHARES)

/** Rounded in basis points: their cents are exact all the same. */
const THIRD = Math.round(WHOLE_BPS / 3)
const TWO_THIRDS = Math.round((WHOLE_BPS * 2) / 3)
const FRACTIONS: readonly [RegExp, number][] = [
  [/\b(?:moitie|50 50|en deux|a parts? egales?)\b/, WHOLE_BPS / 2],
  [/\b(?:deux|2) tiers\b/, TWO_THIRDS],
  [/\btiers\b/, THIRD],
  [/\b(?:trois|3) quarts\b/, (WHOLE_BPS * 3) / 4],
  [/\bquart\b/, WHOLE_BPS / 4],
  // « J’ai avancé 40 € pour Camille »: it was all for them.
  [/\b(?:tout|en entier|la totalite|(?:j ai|on a) avance)\b/, WHOLE_BPS],
]
const PERCENT = /\b(\d{1,3}) ?%/

/** The fraction of it that is theirs. */
export function readFraction(said: Said): number | null {
  const percent = Number(PERCENT.exec(said.plain)?.[1] ?? 0) * 100
  if (percent > 0 && percent <= WHOLE_BPS) return percent
  return FRACTIONS.find(([words]) => said.says(words))?.[1] ?? null
}

/** That fraction of an amount, half to even. */
export function fractionOf(cents: number, bps: number): number {
  if (bps === THIRD) return divideIntHalfEven(cents, 3)
  if (bps === TWO_THIRDS) return divideIntHalfEven(cents * 2, 3)
  return basisPointsOf(cents, bps)
}

/** « 10 € pour lui », « Léa me doit 15 € »: theirs, not the whole. */
const THEIRS =
  /\b(?:(?:me|nous) doit|sa part|doit (?:me |nous )?(?:rendre|rembourser)|(?:pour|a) (?:lui|elle))\b/
export const saysTheirPart = (said: Said): boolean => said.says(THEIRS)
