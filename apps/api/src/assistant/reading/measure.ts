import type { IntentId } from '../intents'

/** What is asked of a figure; none, the figure itself. */
export const MEASURES = [
  'count',
  'largest',
  'smallest',
  'last',
  'first',
  'when',
  'compare',
  'share',
  'over',
  'within',
  'coming',
  'done',
  'afford',
  'gain',
  'invested',
  'dividends',
  // What a payslip holds besides the pay.
  'gross',
  'taxable',
  'tax',
  'contributions',
  // What a trip costs a km.
  'cost',
  // What a car's odometer says.
  'odometer',
] as const
export type Measure = (typeof MEASURES)[number]

/** « Par mois », « par an », or each time (« mon panier moyen »). */
export const RHYTHMS = ['day', 'week', 'month', 'year', 'operation'] as const
export type Rhythm = (typeof RHYTHMS)[number]

/** « Dans quel magasin », « quel mois »: what is put in order. */
export const SORTINGS = ['category', 'shop', 'month', 'day', 'weekday'] as const
export type Sorting = (typeof SORTINGS)[number]

/** What says it: a pattern, or two of them where one must be absent. */
type Asks<T> = readonly [T, RegExp | ((text: string) => boolean)]
type Read<T> = readonly Asks<T>[]

const EACH: Read<Rhythm> = [
  [
    'operation',
    /\b(?:(?:panier|ticket|prix|montant) moyen|(?:a )?chaque (?:fois|passage|visite|achat|repas)|par (?:repas|achat|passage|plein|fois|visite|commande|ticket|resto)|un (?:repas|achat|plein|resto)\b(?=.*\bmoyenne\b))/,
  ],
  [
    'day',
    /\b(?:par jour|chaque jour|tous les jours|quotidien\w*|journalier\w*)\b/,
  ],
  ['week', /\b(?:par semaine|chaque semaine|toutes les semaines|hebdo\w*)\b/],
  [
    'year',
    /\b(?:par an|par annee|chaque annee|tous les ans|annuel\w*|a l annee)\b/,
  ],
  [
    'month',
    /\b(?:(?<!mois )par mois|chaque mois|tous les mois|mensuel\w*|moyen|moyenne|habituellement|d habitude|normalement)\b/,
  ],
]

const ORDERED: Read<Sorting> = [
  // « Quel jour j’ai dépensé le plus » was one day, « je dépense » a habit.
  [
    'day',
    /\b(?:quel jour (?:est ce que )?(?:j ai|on a)\b.*\bplus|(?:plus grosse|pire) journee)\b/,
  ],
  ['weekday', /\bquels? jours?\b.*\ble plus\b|\bplus les? week ?ends?\b/],
  [
    'month',
    /\b(?:quels? mois|quand (?:est ce que )?j ai le plus|(?:meilleur|pire) mois|mois (?:ou|le plus))\b/,
  ],
  [
    'shop',
    /\b(?:quels? (?:magasins?|supermarches?|commerces?|enseignes?|commercants?|marchands?|restos?|restaurants?)|quelles? (?:boutiques?|enseignes?)|chez qui|mes (?:magasins?|commerces?|commercants?|enseignes?)|par (?:magasin|commerce|commercant|enseigne)|ou je (?:vais|vas|suis alle\w*|depense|achete) le plus)\b/,
  ],
  [
    'category',
    /\b(?:categories?|repartitions?|camemberts?|postes?|ou (?:est |sont )?(?:part|passe|va|file)\w*|(?:d ou|ou) (?:vien\w+|provien\w+)|(?:ce qui|qu est ce qui) (?:me |nous )?coute le plus)\b/,
  ],
]

/** « C’était quand mon dernier resto », « la dernière fois ». */
const LAST: readonly [Measure, RegExp] = [
  'last',
  /\b(?:dernier|derniere|derniers|dernieres|recent\w*)\b/,
]
const COUNT: readonly [Measure, RegExp] = [
  'count',
  /\b(?:combien de fois|(?:(?<!suis a )combien|nombre) d(?:e|es)? (?:operations?|transactions?|paiements?|achats?|depenses?|commandes?|pleins?|restos?|restaurants?|virements?|retraits?|remboursements?|abonnements?|comptes?|prelevements?|passages?))\b/,
]
const COMPARE: readonly [Measure, RegExp] = [
  'compare',
  /\b(?:(?:plus|moins|autant) (?:qu|que)|(?:plus|moins|autant)\b.*\bque?(?: \w+)? #|compar\w+|par rapport|versus|differences?|ecarts?|augment\w+|baiss\w+|diminu\w+|explos\w+|grimp\w+|ce qui a (?:chang|boug)\w+|hausse|evolue\w*|d habitude|ete (?:tres |assez |plutot )?(?:raisonnables?|sages?|econom\w+|depensi\w+)|(?:trop|beaucoup) (?:depense|paye|claque|crame)\w*|(?:depense|paye|claque|crame)\w* (?:trop|beaucoup)|pourquoi\b.*\b(?:plus|moins|autant|trop))/,
]
/** « J’ai dépensé plus que je n’ai gagné »: what was kept says it. */
export const LESS_THAN_EARNED =
  /\bdepens\w+ (?:plus|moins|autant) (?:que?|qu)\b.*\b(?:gagn\w+|touch\w+|rentr\w+|recu|revenus?|salaires?)\b/
const LARGEST: readonly [Measure, RegExp] = [
  'largest',
  /\b(?:(?:plus|tres) (?:gros|grosse|grosses|grand|grande|grandes|cher|chere|chers|cheres|eleve\w*|importante?s?|rempli|garni)|top|record|maximum|(?:le )?plus d argent|coute le plus|laquelle\b.*\ble plus)\b/,
]
const FIRST: readonly [Measure, RegExp] = [
  'first',
  /\b(?:depuis (?:quand|combien)|premiere fois|premiers? achats?)\b/,
]
const WHEN: readonly [Measure, RegExp] = [
  'when',
  /\b(?:quand|quel jour|quelle date)\b/,
]
/** Of a day gone: « quand est-ce que j’ai payé », « c’était quand ». */
const GONE =
  /\b(?:j ai|on a|a t|m a|m ont|etait|etais|a ete|est (?:passe|tombe|arrive)e?|suis (?:alle|parti)e?)\b/
/** « Quand est-ce que je touche mon salaire »: the next one. */
const NEXT: Asks<Measure> = [
  'coming',
  (text) =>
    /\bprochain\w*\b/.test(text) || (WHEN[1].test(text) && !GONE.test(text)),
]

/** It asks for more than a yes: « combien j’ai déjà payé ». */
const OPEN =
  /\b(?:combien|quand|quels?|quelles?|quoi|qui|pourquoi|comment|qu est ce|(?<!est )ce que j|^ou (?:est|sont|a|ont))\b/
/** « Est passé », « a déjà été prélevé », « m’a remboursé ». */
const HAPPENED =
  /\b(?:est|sont|a|ont)(?: bien| deja| enfin| ete)* (?:passe|tombe|arrive|preleve|debite|credite|vire|verse|paye|encaisse|rembourse|recredite)e?s?\b/
/** « J’ai reçu », « ai-je déjà payé »: asked, with or without « ? ». */
const RECEIVED =
  /^(?:est ce que )?(?:j ai|ai je|on a)(?: bien| deja| ete)* (?:paye|recu|touche|regle|rembourse)\w*\b/
/** « Je suis allé chez le coiffeur »: told, unless a question says so. */
const DID =
  /^(?:est ce que )?(?:j ai|ai je|on a|je suis|on est)(?: deja)? (?:achete|depense|alle|pris|commande|mange|retire|fait|voyage)\w*\b/

/** What is left of a question, and whether it ends with « ? ». */
export interface Asking {
  readonly left: string
  readonly asked: boolean
}

/** « Mon loyer est passé ? », « est-ce que j’ai payé »: yes, or no. */
export const asksWhether = ({ left, asked }: Asking) =>
  !OPEN.test(left) &&
  (HAPPENED.test(left) ||
    RECEIVED.test(left) ||
    (DID.test(left) && (asked || /^(?:est ce que|ai je)\b/.test(left))))
/** « J’ai payé deux fois ? »: the rows say it, no yes does. */
const TWICE = /\b(?:(?:deux|2) fois|en double|doublons?)\b/
const SHARE: readonly [Measure, RegExp] = [
  'share',
  /\b(?:pourcentages?|pourcent|quelle part|proportion|taux)\b/,
]
const COMING: readonly [Measure, RegExp] = [
  'coming',
  /\b(?:(?:va|vont)(?: encore)? (?:tomber|arriver|etre preleve\w*)|(?:doit|doivent) (?:encore )?(?:etre )?(?:debite|preleve|passer|tomber|partir)\w*|a venir|a payer|arrivent|prochain\w*|bientot)\b/,
]
const OVER: readonly [Measure, RegExp] = [
  'over',
  /\b(?<!sans )(?:depass\w+|explos\w+|creve\w*|trop depense|debord\w+|a saute|ont saute)\b/,
]
/** « Je peux encore me faire un resto ? »: yes, while some is left. */
const ONE_MORE: Asks<Measure> = [
  'within',
  (text) =>
    !/\b(?:combien|quoi)\b/.test(text) &&
    /\bpe(?:ux|ut) (?:je |on )?encore\b|\bsans (?:depasser|exploser|deborder)\b/.test(
      text,
    ),
]
const WITHIN: readonly [Measure, RegExp] = [
  'within',
  /\b(?:tiens|tient|respect\w+|dans (?:le|mon|mes|les) (?:budgets?|clous)|encore (?:de l argent|du budget|de quoi)|assez)\b/,
]
const IN_THE_RED: readonly [Measure, RegExp] = [
  'over',
  /\b(?:decouverts?|dans le rouge|en negatif|sous zero)\b/,
]
const GAIN: readonly [Measure, RegExp] = [
  'gain',
  /\b(?:gagn\w+|perd\w*|performances?|plus values?|moins values?|rendements?|rapport\w+|benefices?|gains?|pertes?|(?:a|ont) pris)\b/,
]
const INVESTED: readonly [Measure, RegExp] = [
  'invested',
  /\b(?:investi\w*|mis|verse\w*|place)\b/,
]

const OPERATIONS = [
  COUNT,
  FIRST,
  COMPARE,
  SHARE,
  ['smallest', /\b(?:plus petite?s?|moins (?:cher|chere|eleve\w*))\b/],
  LARGEST,
  LAST,
  NEXT,
  WHEN,
] as const satisfies Read<Measure>

/** What can be asked of each request: a budget has no « last time ». */
const ASKED_OF: Partial<Record<IntentId, Read<Measure>>> = {
  spending: OPERATIONS,
  income: OPERATIONS,
  refunds: OPERATIONS,
  search: OPERATIONS,
  balances: [COUNT, COMPARE, LARGEST, IN_THE_RED],
  net_worth: [COMPARE],
  savings: [
    SHARE,
    [
      'compare',
      (text) => COMPARE[1].test(text) && !LESS_THAN_EARNED.test(text),
    ],
  ],
  budget: [OVER, WITHIN, ONE_MORE],
  forecast: [COMING, IN_THE_RED],
  subscriptions: [COUNT, FIRST, NEXT, WHEN, LARGEST, COMPARE, COMING],
  envelopes: [WITHIN],
  owed: [['done', /\b(?:rembours\w+|rendu\w*|regle\w*)\b/]],
  investments: [['dividends', /\bdividendes?\b/], COMPARE, GAIN, INVESTED],
  crypto: [GAIN, INVESTED],
  payslips: [
    ['share', /\btaux\b/],
    [
      'count',
      /\b(?:combien|nombre) d(?:e|es)? (?:bulletins?|fiches?|feuilles?)\b/,
    ],
    ['taxable', /\bimposables?\b/],
    ['tax', /\b(?:impots?|a la source|prelevements?)\b/],
    ['contributions', /\b(?:cotisations?|charges?)\b/],
    ['gross', /\bbruts?\b/],
  ],
  documents: [['count', /\b(?:combien|nombre)\b/]],
  cars: [
    ['cost', /\b(?:conso|consomm\w*|(?:au|par|du) (?:km|kilometre))\b/],
    ['odometer', /\b(?:compteurs?|kilometrages?|km|kilometres?)\b/],
    LARGEST,
  ],
  trips: [['cost', /\b(?:cout\w*|prix|revien\w+)\b/]],
}

function firstRead<T>(text: string, read: Read<T>): T | null {
  return (
    read.find(([, says]) =>
      typeof says === 'function' ? says(text) : says.test(text),
    )?.[0] ?? null
  )
}

/** What a question asks of its request, besides the thing itself. */
export interface SaidMeasure {
  readonly measure: Measure | null
  readonly per: Rhythm | null
  readonly by: Sorting | null
}

/** The requests about operations, that can be put in order. */
const SORTED: ReadonlySet<IntentId> = new Set<IntentId>([
  'spending',
  'income',
  'refunds',
  'savings',
])

/** What an order says already. */
const IN_ORDER: ReadonlySet<Measure> = new Set<Measure>([
  'largest',
  'when',
  'coming',
])

/** What a sum adds to a forecast: « je peux me permettre 300 € ? ». */
export const AFFORD: SaidMeasure = { measure: 'afford', per: null, by: null }

/** What a yes answers better than a day: « mon dernier loyer est passé ? ». */
const WHETHER_FIRST: ReadonlySet<Measure | null> = new Set([
  null,
  'last',
  'coming',
])
const LOOKED_FOR: ReadonlySet<IntentId> = new Set<IntentId>([
  'spending',
  'income',
  'refunds',
  'search',
])

/** `left`: once the days, amounts and accounts are read. */
export function readMeasure(intent: IntentId, asking: Asking): SaidMeasure {
  const { left: text } = asking
  const by = SORTED.has(intent) ? firstRead(text, ORDERED) : null
  const said = firstRead(text, ASKED_OF[intent] ?? [])
  const whether =
    LOOKED_FOR.has(intent) &&
    WHETHER_FIRST.has(said) &&
    !TWICE.test(text) &&
    asksWhether(asking)
  const measure = whether ? 'done' : said
  return {
    by,
    // « Quel mois j’ai le plus dépensé »: the order says it all.
    measure: by && measure && IN_ORDER.has(measure) ? null : measure,
    per: by || measure === 'compare' ? null : firstRead(text, EACH),
  }
}
