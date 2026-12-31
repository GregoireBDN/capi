import type { AccountType } from '#/database/schema'
import { GRAPH } from '../graph'
import { asksWhether } from '../measure'
import {
  both,
  either,
  hasAccount,
  hasAmount,
  hasCategory,
  hasEnvelope,
  hasPeriod,
  hasPerson,
  hasRange,
  hasShop,
  isBroad,
  leaves,
  never,
  type Rule,
  type RuleWords,
  says,
  saysEnvelope,
  type When,
} from './rule'

const INVESTED: ReadonlySet<AccountType> = new Set<AccountType>([
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
])

const SPENT = leaves(
  /\b(?:depens\w+|claqu\w+|cout\w+|lach\w+|flamb\w+|cram\w+|craqu\w+|achet\w+|achats?|pay\w+|paie|paies|laiss\w+|sorti\w*|sort|retir\w+|utilise\w*|prix|frais|courses|pleins?|command\w+|passages?|restos?|restaurants?)\b/,
)
const EARNED = leaves(
  /\b(?:gagn\w+|salaires?|(?:ma|la|une|mes) paie|paye (?:de|du)|touche\w*|revenus?|rentrees?|rentre|encaiss\w+|recus?|recue|recois|recoit|verse|vire|aides?|allocations?|primes?)\b/,
)
/** « La sécu m’a remboursé »: it came in, whoever paid it back. */
const PAID_BACK = says(
  /\b(?:(?<!\bon )a|ont|ete|est ce que (?:j ai|on a)) (?:bien |deja |ete )*rembourse\w*\b/,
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
  /^(?:(?:et|alors|donc|la|bon|dis|c est quoi|quel(?:le)? est|montre moi|resume(?: moi)?) )*(?:ou (?:est ce que )?(?:j )?en (?:suis|sommes)(?: je| nous| on)?(?: financierement)?|(?:ou en (?:sont|est) )?(?:mes finances|ma situation(?: financiere)?))\b/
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
      either(says(ALL_OF_IT), both(isBroad, says(NOTHING_ELSE))),
    ),
  },
]

/** The money to come, owed, set aside or capped. */
const PLANNED: readonly Rule[] = [
  {
    intent: 'owed',
    when: either(
      says(
        /\b(?:(?:me|nous|m|t|lui) (?:doi\w+|devai\w+)|(?:je|j|on) (?:doi[st]|devais)\b|dettes?|creances?|depenses partagees|rembourse (?:tout|partout)|tout rembourse|on me doit|mes potes|a jour avec moi|(?:sa|leur) part|sommes? dues?)/,
      ),
      both(
        hasPerson,
        either(never(SPENT), says(/\b(?:comptes?|ou|reste|encore)\b/)),
      ),
      // « Zoé m’a remboursé ? »: nobody they know, and no shop.
      both(PAID_BACK, hasShop, ({ isShop }) => !isShop),
      says(
        /^(?:(?:mes|les|avec|et) )*(?:contacts?|amis?|amies?|proches|copains?|copines?)$/,
      ),
    ),
  },
  {
    intent: 'envelopes',
    when: either(
      saysEnvelope,
      // « Des infos sur mon apport », « l’apport immobilier ».
      both(
        hasEnvelope,
        never(hasCategory),
        never(hasAmount),
        either(isBroad, leaves(/^(?:(?:mon|ma|mes|l|le|la|les|#) ?)*$/)),
      ),
      both(
        hasEnvelope,
        never(says(/\b(?:depens\w+|cout\w+|claqu\w+)\b/)),
        says(
          /\b(?:manque|combien|reste|objectif|projet|ou|avance|assez|reserve|pour)\b/,
        ),
      ),
    ),
  },
  {
    intent: 'forecast',
    when: both(
      says(
        /\b(?:fin (?:du|de|de ce) mois(?! d)|fini\w* (?:le|ce) mois|(?:vais|va|serai|finir\w*)\b.*\bdans le rouge|previsions?|previsionnel|prevus? (?:au|le|pour)|projection|estimer|final|tenir jusqu|va passer|(?:va|vont)(?: encore)? tomber|prelevements? (?:arrivent|qui arrivent|a venir)|paiements? a venir|quels? prelevements?|(?:vais|va|serai|risque\w*|finir\w*|termin\w+)\b.*\b(?:decouvert|negatif)|une fois tout paye|aurai|aura|restera|dans (?:une|deux|trois|\d+) semaines?)\b/,
      ),
      never(says(/\bbudgets?\b|\bpar jour\b|\bchaque mois\b/)),
    ),
  },
  {
    intent: 'budget',
    when: either(
      says(
        /\bbudgets?\b|\b(?:encore|peux) (?:encore )?(?:depenser|aller)\b|\breste a depenser\b|\b(?:de la marge|large sur|(?:ma|mes) limites?|depassements?|dans les clous|encore droit|j ai prevu)\b|\bcombien par jour\b|\bpar jour jusqu\b/,
      ),
      both(
        hasCategory,
        never(hasAccount),
        says(
          /\b(?:reste|restant|encore (?:de l argent|du budget|de quoi)|assez)\b/,
        ),
        never(says(/\bsalaire\b/)),
      ),
    ),
  },
  {
    intent: 'todo',
    when: says(
      /\b(?:(?:a|reste) (?:faire|verifier|revoir|valider|regler|traiter|ranger|confirmer|classer)|en attente|cloche|sans categorie|de mon cote|mes taches|ce qu il faut)\b/,
    ),
  },
  {
    intent: 'imports',
    when: says(
      /\b(?:releves?|importe\w*|imports?|a jour|synchronis\w+|bien connectee)\b/,
    ),
  },
]

/** « Où part mon argent » asks nothing of what is left of it. */
const GONE = /\bou (?:est |sont )?(?:part|passe|va|file)\w*\b/

/** « Combien en tout, la semaine dernière ? », its days taken out. */
const NOTHING_BUT_DAYS =
  /^combien(?: (?:en|au|ce|ci|sur|pour|pendant|depuis|de|du|l|la|le|tout|total|#))+$/

/** What comes back, and what is owned. */
const OWNED: readonly Rule[] = [
  { intent: 'spending', when: says(GONE) },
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
        /\b(?:abonnements?|abonne|(?:charges?|frais) fixes?|charges|prelev\w+|recurren\w+|regulieres?|forfaits?|echeances?|se renouvelle|tout seul|tout le temps|automatiquement|quand (?:tombe|passe))\b(?!.*\b(?:salaires?|primes?|aides?)\b)/,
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
      /\b(?:patrimoine|fortune|richesse|je vaux|(?:j ai|ai je|possede) en tout|tout (?:mon|cet) (?:argent|pognon|fric|ble)|enrichi\w*|appauvri\w*|addition\w+ tou\w+|si je compte tout|tout compris|(?:valeur|montant) (?:totale?|globale?)|possessions|mes actifs(?! numer\w+)|comptes (?:et|plus) \w+)\b/,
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
    ),
  },
  {
    intent: 'month',
    when: both(
      says(/\b(?:bilans?|resum\w+|recap\w*|s est passe|clotur\w+)\b/),
      never(isAbout('week')),
    ),
  },
  {
    intent: 'balances',
    when: both(
      says(
        /\b(?:soldes?|decouverts?|dans le rouge|(?:mes|de|quel|quels|tous les) comptes?|combien j ai(?: d argent)?$|combien d argent$|(?:en|a la) banque|compte epargne|fonds|mes sous|mon (?:fric|pognon)|ma thune|(?:regarder|voir) (?:les|mes) comptes|reste\w* (?:combien |quoi )?(?:dessus|dedans))\b/,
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
