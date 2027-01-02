import { ENVELOPE_TEMPLATES } from '@capi/shared/envelopes'
import type { CategoryIcon } from '#/categories'
import type { KnownNames } from '../reading/details'
import { DRAFT_NAME_MAX } from './draft'
import { Said } from './said'

/** What comes before the name: « crée-moi une enveloppe pour… ». */
const UP_TO_IT =
  /^.*?\b(?:enveloppe|cagnotte|tirelire|reserve|objectif(?: d epargne)?|budget|economiser|epargner|economies|de cote)\b/
const AT_THE_START = /^(?:il (?:me |nous )?(?:faut|faudrait) )?pour\b/
/** « Je veux partir au Japon ». */
const LEAVING = /^.*?\b(?:partir|aller|voyager)\b/
const ORDER_AFTER =
  /\b(?:(?:cree\w*|ouvre|fais|mets|met|je veux|je voudrais|il (?:me |nous )?(?:faut|faudrait))\b.*)$/
const POLITE = /\b(?:s il (?:te|vous) plait|stp|svp|merci|nouvel(?:le)?)\b/
const LEADS =
  /^(?:[^a-z\d]+|(?:appelee?|nommee?|intitulee?|qui s appelle|pour|afin de|d epargne|de cote|d|de|du|des|le|la|les|l|mon|ma|mes|un|une|notre|nos|partir|aller|au|aux|a|en|m acheter|acheter|m offrir|me payer|payer|avec|moi|nous)(?: |$))+/
/** One sign at a time: no `+` inside the repeated group. */
const TRAILS =
  /(?:[^\p{L}\p{N})]|\b(?:pour|de|d|a|en|et|avec|dans|le|la|l)\b)+$/u

const capital = (name: string) => name.slice(0, 1).toUpperCase() + name.slice(1)

/** A name as it is written, without what leads to it. */
export function cleanName(said: Said): string | null {
  const name = said.without(POLITE).without(LEADS).without(TRAILS).text
  return /[\p{L}\p{N}]/u.test(name)
    ? capital(name).slice(0, DRAFT_NAME_MAX).trim()
    : null
}

/**
 * The name of what is set aside for, in the user's own words: « crée une
 * enveloppe pour l’anniversaire de Léa » is « Anniversaire de Léa ». Its
 * amount and its day are taken out before.
 */
export function readEnvelopeName(said: Said): string | null {
  const start = [UP_TO_IT, LEAVING].find((one) => said.says(one))
  const after = start && cleanName(said.without(start))
  if (after) return after
  // « Pour le Japon, mets de côté… »: the name is said first.
  return said.says(AT_THE_START) ? cleanName(said.without(ORDER_AFTER)) : null
}

type Look = (typeof ENVELOPE_TEMPLATES)[number]

/** What a name says it is for, by the key of its template. */
const MEANS: readonly [key: string, RegExp][] = [
  [
    'gifts',
    /\b(?:cadeaux?|noel|anniversaires?|naissance|saint valentin|fetes?)\b/,
  ],
  [
    'safety',
    /\b(?:imprevus?|urgences?|coups? durs?|securite|matelas|precaution)\b/,
  ],
  [
    'deposit',
    /\b(?:apport|immobilier|maison|appart\w*|logement|travaux|cuisine|demenagement|caution|jardin|terrasse)\b/,
  ],
  [
    'trip',
    /\b(?:voyages?|vacances|week ?ends?|sejour|road ?trip|randonnee|ski|plage|croisiere|camping|japon|tokyo|italie|rome|venise|florence|naples|sicile|sardaigne|espagne|barcelone|madrid|seville|portugal|lisbonne|porto|grece|athenes|crete|londres|angleterre|ecosse|irlande|dublin|islande|norvege|suede|danemark|copenhague|finlande|laponie|allemagne|berlin|autriche|vienne|suisse|belgique|bruxelles|amsterdam|pays bas|croatie|prague|budapest|turquie|istanbul|maroc|marrakech|tunisie|egypte|canada|montreal|quebec|etats unis|usa|new york|californie|mexique|perou|bresil|argentine|thailande|bangkok|vietnam|bali|indonesie|coree|seoul|chine|inde|australie|nouvelle zelande|corse|bretagne|normandie|mont blanc|reunion|martinique|guadeloupe)\b/,
  ],
  [
    'purchase',
    /\b(?:ordi\w*|mac|macbook|pc|telephone|iphone|velo|voiture|moto|scooter|canape|lit|meubles?|tele|television|console|playstation|switch|appareil photo|casque|montre|guitare|piano|achat)\b/,
  ],
]

/** The icon, the colour and the categories it starts with. */
export function lookOf(
  name: string,
  { categories }: Pick<KnownNames, 'categories'>,
): { icon: CategoryIcon; color: string; categoryIds: string[] } {
  const said = Said.of(name)
  const key = MEANS.find(([, words]) => said.says(words))?.[0] ?? 'other'
  const look: Look = ENVELOPE_TEMPLATES.find((one) => one.key === key)!
  return {
    icon: look.icon as CategoryIcon,
    color: look.color,
    categoryIds: categories
      .filter(({ slug }) => slug && look.categorySlugs.includes(slug))
      .map(({ id }) => id),
  }
}

/** « Lisbonne »: an envelope for a trip, whatever it was called. */
export const isTrip = (name: string): boolean =>
  Said.of(name).says(MEANS.find(([key]) => key === 'trip')![1])
