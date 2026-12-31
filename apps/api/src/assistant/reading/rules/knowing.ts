import type { AccountType } from '#/database/schema'
import { GRAPH } from '../graph'
import { asksWhether, LESS_THAN_EARNED } from '../measure'
import { PART_OF_PAY } from '../said-around'
import { PAID_BACK, PLANNED, PLANNED_FOR, SPENT } from './planned'
import {
  both,
  either,
  hasAccount,
  hasAmount,
  hasCategory,
  hasPeriod,
  hasRange,
  hasShop,
  isBroad,
  isStrange,
  leaves,
  never,
  type Rule,
  type RuleWords,
  says,
  type When,
} from './rule'

const INVESTED: ReadonlySet<AccountType> = new Set<AccountType>([
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
])

const EARNED = leaves(
  /\b(?:(?:est|sont) entree?s?|m (?:a|ont) (?:donne|envoye|file|offert)|gagn\w+|salaires?|(?:ma|la|une|mes) paie|paye (?:de|du)|entrees (?:d argent|financieres?)|touche\w*|revenus?|rentrees?|rentre|encaiss\w+|recus?|depots?|recue|recois|recoit|verse|vire|aides?|allocations?|primes?)\b/,
)
/** « Combien de remboursements »: a criterion, never a category (#1834). */
const REFUNDS = says(/\bremboursements?\b/)
/** « Combien m’a coûté le match »: money out, whatever else it says. */
const NO_INCOME = says(/\b(?:depens\w+|coute\w*|match)\b/)
const HAVE = says(
  /\b(?:soldes?|reste\w*|restant\w*|encore|avais|avait|j ai|il y a|y a|sur|dans|dispo\w*|contient)\b/,
)
const LOOK = leaves(
  /\b(?:cherche\w*|retrouve\w*|trouve\w*|operations?|mouvements?|transactions?|paiements?|virements?|depots?|retraits?|c est quoi (?:cette|ce|ces)|montre\w*|liste\w*|detail\w*|affiche\w*|dernier\w*|quand)\b/,
)
const COUNTS = says(/\b(?:combien|nombre|total|depens\w+)\b/)

/** « Mes finances », « où j’en suis »: the whole of it, nothing named. */
const ALL_OF_IT =
  /^(?:(?:et|alors|donc|la|bon|dis|c est quoi|quel(?:le)? est|montre moi|resume(?: moi)?) )*(?:ou (?:est ce que )?(?:j )?en (?:suis|sommes)(?: je| nous| on)?(?: financierement)?|(?:ou en (?:sont|est) )?(?:mes finances|ma situation(?: financiere)?)|(?:(?:est ce que|comment) )?je (?:m en (?:sors|tire)|me debrouille|gere (?:bien|mal|comment))|ca va (?:niveau|cote) (?:argent|sous|finances?|thunes?)|(?:(?:bilan|point|etat)(?: de| sur)? )?(?:ma )?situation financiere)\b/
/** Left of « donne-moi des infos », « fais le point sur mon argent ». */
const NOTHING_ELSE =
  /^(?:(?:mon|mes|ma|l|le|les|la|moi|tout|toutes?|ce|que|tu|sais|as|ici|capi|stp|merci|argent|sous|finances?|situation|financiere|perso|personnelles?|compte rendu|en|ce moment|aujourd hui|general) ?)*$/

/** Everything at a glance, instead of one figure or another. */
const OVERVIEW: readonly Rule[] = [
  {
    intent: 'overview',
    when: both(
      never(({ namesOne }) => namesOne),
      never(hasPeriod),
      never(PLANNED_FOR),
      either(says(ALL_OF_IT), both(isBroad, says(NOTHING_ELSE))),
    ),
  },
]

/** « On a été raisonnables ? », « qu’est-ce qui a augmenté »: as before? */
const AS_BEFORE = says(
  /\b(?:j ai|on a) ete (?:tres |assez |plutot )?(?:raisonnables?|sages?|econom\w+|depensi\w+)\b|\bce qui a (?:le plus |autant |tant )?(?:augment|explos|grimp|baiss|diminu|chang|boug)\w+\b/,
)
/** « Où part mon argent » asks nothing of what is left of it. */
const GONE =
  /\bou (?:est |sont )?(?:part|passe|va|file)\w*\b|\b(?:a|dans) quels? (?:magasins?|commerces?|supermarches?)\b/

/** « Combien en tout, la semaine dernière ? », its days taken out. */
const NOTHING_BUT_DAYS =
  /^combien(?: (?:en|au|ce|ci|sur|pour|pendant|depuis|de|du|l|la|le|tout|total|#))+$/

/** What comes back, and what is owned. */
const OWNED: readonly Rule[] = [
  {
    intent: 'savings',
    when: either(
      says(LESS_THAN_EARNED),
      says(/\bau dessus de (?:mes|nos) moyens\b/),
    ),
  },
  { intent: 'search', when: isStrange },
  {
    // « Mes titres restaurant sont arrivés ? »: received, never invested.
    intent: 'income',
    when: both(
      ({ typeSaid }) => typeSaid === 'meal_voucher',
      says(/\b(?:arrive|tombe|credite|verse|recharge)\w*\b/),
    ),
  },
  { intent: 'spending', when: either(says(GONE), says(PART_OF_PAY)) },
  {
    // « Netflix est passé ? »: the operation is looked for, not its price.
    intent: 'spending',
    when: both(
      either(hasShop, hasCategory),
      asksWhether,
      never(either(EARNED, REFUNDS, PAID_BACK)),
    ),
  },
  {
    intent: 'subscriptions',
    when: either(
      says(
        /\b(?:abonnements?|abonne|engagements?|(?:charges?|frais|depenses?) (?:fixes?|obligatoires?)|charges|prelev\w+|recurren\w+|regulieres?|forfaits?|echeances?|se renouvelle|tout seul|tout le temps|automatiquement|quand (?:tombe|passe))\b(?!.*\b(?:salaires?|primes?|aides?)\b)/,
      ),
      both(says(/\b(?:paie|sort|part)\w*\b.*\btous les mois\b/)),
    ),
  },
  {
    // « Et Netflix ? »: after another question, asked the same.
    intent: 'subscriptions',
    bare: true,
    when: both(({ isSubscription }) => isSubscription, never(hasPeriod)),
  },
  {
    intent: 'crypto',
    when: either(
      ({ typeSaid }) => typeSaid === 'crypto',
      says(
        /\b(?:cryptos?|cryptomonnaies?|bitcoins?|btc|ethereums?|eth|solana|jetons?|tokens?|actifs numeriques)\b/,
      ),
    ),
  },
  {
    intent: 'net_worth',
    when: says(
      /\b(?:patrimoine|fortune|richesse|(?:mon|le|du) capital|combien (?:de |d )?(?:argent|sous|thunes?|fric|pognon|ble) (?:au total|en tout)|je vaux|(?:j ai|ai je|possede) en tout|tout (?:mon|cet) (?:argent|pognon|fric|ble)|enrichi\w*|appauvri\w*|addition\w+ tou\w+|si je (?:compte|vend\w*) tout|tout compris|mon total(?! restant)|possessions|mes actifs(?! numer\w+)|comptes (?:et|plus) \w+)\b/,
    ),
  },
  {
    // « La valeur totale », never « le montant total de mes dépenses ».
    intent: 'net_worth',
    when: both(
      says(/\b(?:valeur|montant) (?:totale?|globale?)\b/),
      never(either(SPENT, EARNED)),
    ),
  },
  {
    intent: 'investments',
    when: either(
      ({ typeSaid }) => typeSaid !== null && INVESTED.has(typeSaid),
      says(
        /\b(?:placements?|investi\w*|bourse|actions?|dividendes?|plus values?|etf|portefeuille|mes titres)\b/,
      ),
    ),
  },
  {
    intent: 'savings',
    when: either(
      says(
        /\b(?:(?<!compte )epargn\w+|economis\w+|economies?|(?:mis|mets|mettre|met) de cote|de cote|matelas|d avance|(?:je|j ai) garde|me reste chaque mois)\b/,
      ),
      both(
        ({ typeSaid }) => typeSaid === 'savings',
        says(/\b(?:verse\w*|mis)\b/),
      ),
    ),
  },
]

/** « Biocoop », « et chez Lidl »: a name, and next to nothing else. */
const SHORT = /^(?:\S+ ?){1,4}$/

const isAbout =
  (unit: string) =>
  ({ periods }: RuleWords) =>
    periods[0]?.unit === unit

/** « Novembre, ça a donné quoi », « comment s’est fini le mois ». */
const WENT = both(
  ({ namesOne }) => !namesOne,
  says(
    /\bca (?:a )?donne quoi\b|\bs est (?:bien |mal )?(?:passe|fini|termine)e?\b|\bc etait (?:comment|bien|un bon|un mauvais)\b|\bou (?:j )?en (?:suis|etais|suis je)\b/,
  ),
)

const isAlone: When = both(
  isBroad,
  hasPeriod,
  ({ namesOne }) => !namesOne,
  leaves(/^(?:(?:mois|annee|mon|l|le|la|ce|cette|ci|#) ?)*$/),
)

/** What is looked back on, then the operations themselves. */
const LOOKED_BACK: readonly Rule[] = [
  { intent: 'year', when: both(isAlone, isAbout('year')) },
  { intent: 'month', when: both(isAlone, isAbout('month')) },
  { intent: 'spending', when: isAlone },
  {
    intent: 'year',
    when: either(
      says(
        /\b(?:mon annee|annee en revue|(?:bilan|resume\w*|recap\w*) .*\b(?:annee|an|annuel)\b|bilan annuel)\b/,
      ),
      both(isAbout('year'), says(/\b(?:bilan|resum\w+|recap\w*)\b/)),
      both(isAbout('year'), WENT),
    ),
  },
  {
    intent: 'month',
    when: either(
      both(
        says(
          /\b(?:bilans?|resum\w+|recap\w*|s est passe|clotur\w+|compte rendu)\b/,
        ),
        never(isAbout('week')),
      ),
      both(isAbout('month'), WENT),
    ),
  },
  {
    intent: 'balances',
    when: both(
      says(
        /\b(?:soldes?|decouverts?|dans le rouge|total restant|(?:mes|de|quel|quels|tous les) comptes?|combien j ai(?: d argent)?$|combien d argent$|(?:en|a la) banque|compte epargne|fonds|mes sous|mon (?:fric|pognon)|ma thune|(?:regarder|voir) (?:les|mes) comptes|reste\w* (?:combien |quoi )?(?:dessus|dedans))\b/,
      ),
      never(says(/\b(?:depens\w+|sorti\w*|operations?|paiements?)\b/)),
    ),
  },
  {
    intent: 'refunds',
    when: both(either(REFUNDS, PAID_BACK), never(NO_INCOME)),
  },
  { intent: 'income', when: both(EARNED, never(NO_INCOME)) },
  {
    intent: 'balances',
    when: both(hasAccount, HAVE, never(SPENT), never(LOOK)),
  },
  {
    intent: 'search',
    when: both(
      LOOK,
      never(says(GRAPH)),
      either(never(COUNTS), hasAmount, says(/\b(?:operations|transactions)\b/)),
    ),
  },
  {
    intent: 'spending',
    when: either(
      SPENT,
      hasRange,
      says(
        /\b(?:mes (?:commerces|magasins|enseignes)|ou je (?:vais|vas|suis alle\w*) le plus)\b/,
      ),
    ),
  },
  {
    intent: 'spending',
    when: both(
      hasShop,
      says(
        /\b(?:combien|total|nombre|moyen\w*|chaque fois|est ce que|est (?:deja |bien )?(?:passee?|tombee?))\b/,
      ),
    ),
  },
  { intent: 'spending', when: AS_BEFORE },
  {
    intent: 'spending',
    when: ({ periods }) => periods.length > 1,
  },
  {
    intent: 'spending',
    bare: true,
    when: both(hasAccount, hasPeriod, says(/\b(?:cb|cartes?)\b/)),
  },
  { intent: 'balances', bare: true, when: hasAccount },
  {
    intent: 'spending',
    bare: true,
    when: either(hasCategory, both(hasShop, leaves(SHORT))),
  },
  {
    // « Depuis le début du mois, j’en suis à combien »
    intent: 'spending',
    when: says(/\ben (?:suis|est|sommes) (?:je |on |nous )?a combien\b/),
  },
  {
    // « Combien la semaine dernière ? »: how much went out, unless another
    // question came before.
    intent: 'spending',
    bare: true,
    when: both(hasPeriod, leaves(NOTHING_BUT_DAYS)),
  },
]

/** What the user wants to know, the precise requests first. */
export const KNOWING: readonly Rule[] = [
  ...OVERVIEW,
  ...PLANNED,
  ...OWNED,
  ...LOOKED_BACK,
]
