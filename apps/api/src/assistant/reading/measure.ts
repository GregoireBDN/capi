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
  'coming',
  'afford',
  'gain',
  'invested',
  'dividends',
] as const
export type Measure = (typeof MEASURES)[number]

/** « Par mois », « par an », or each time (« mon panier moyen »). */
export const RHYTHMS = ['day', 'week', 'month', 'year', 'operation'] as const
export type Rhythm = (typeof RHYTHMS)[number]

/** « Dans quel magasin », « quel mois »: what is put in order. */
export const SORTINGS = ['category', 'shop', 'month'] as const
export type Sorting = (typeof SORTINGS)[number]

type Read<T> = readonly (readonly [T, RegExp])[]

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
  [
    'month',
    /\b(?:quels? mois|quand (?:est ce que )?j ai le plus|(?:meilleur|pire) mois|mois (?:ou|le plus))\b/,
  ],
  [
    'shop',
    /\b(?:quels? (?:magasins?|commerces?|enseignes?|commercants?|marchands?|restos?|restaurants?)|quelles? (?:boutiques?|enseignes?)|chez qui|mes (?:magasins?|commerces?|commercants?|enseignes?)|par (?:magasin|commerce|commercant|enseigne)|ou je (?:vais|vas|suis alle\w*|depense|achete) le plus)\b/,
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
  /\b(?:combien de fois|(?:combien|nombre) d(?:e|es)? (?:operations?|transactions?|paiements?|achats?|depenses?|commandes?|pleins?|restos?|restaurants?|virements?|retraits?|remboursements?|abonnements?|comptes?|prelevements?|passages?))\b/,
]
const COMPARE: readonly [Measure, RegExp] = [
  'compare',
  /\b(?:(?:plus|moins|autant) (?:qu|que)|(?:plus|moins|autant)\b.*\bque?(?: \w+)? #|compar\w+|par rapport|versus|differences?|ecarts?|augment\w+|baiss\w+|diminu\w+|hausse|evolue\w*|d habitude|pourquoi\b.*\b(?:plus|moins|autant|trop))/,
]
const LARGEST: readonly [Measure, RegExp] = [
  'largest',
  /\b(?:(?:plus|tres) (?:gros|grosse|grosses|grand|grande|grandes|cher|chere|chers|cheres|eleve\w*|importante?s?|rempli|garni)|top|record|maximum|(?:le )?plus d argent|coute le plus)\b/,
]
const FIRST: readonly [Measure, RegExp] = [
  'first',
  /\b(?:depuis (?:quand|combien)|premiere fois|premiers? achats?)\b/,
]
const WHEN: readonly [Measure, RegExp] = [
  'when',
  /\b(?:quand|quel jour|quelle date)\b/,
]
const SHARE: readonly [Measure, RegExp] = [
  'share',
  /\b(?:pourcentages?|pourcent|quelle part|proportion|taux)\b/,
]
const COMING: readonly [Measure, RegExp] = [
  'coming',
  /\b(?:(?:va|vont)(?: encore)? (?:tomber|arriver|etre preleve\w*)|a venir|a payer|arrivent|prochain\w*|bientot)\b/,
]
const OVER: readonly [Measure, RegExp] = [
  'over',
  /\b(?:depass\w+|explos\w+|creve\w*|trop depense|tiens|respect\w+)\b/,
]
const GAIN: readonly [Measure, RegExp] = [
  'gain',
  /\b(?:gagn\w+|perd\w*|performances?|plus values?|moins values?|rendements?|rapport\w+|benefices?|gains?|pertes?)\b/,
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
  WHEN,
] as const satisfies Read<Measure>

/** What can be asked of each request: a budget has no « last time ». */
const ASKED_OF: Partial<Record<IntentId, Read<Measure>>> = {
  spending: OPERATIONS,
  income: OPERATIONS,
  search: OPERATIONS,
  balances: [COUNT, COMPARE, LARGEST],
  net_worth: [COMPARE],
  savings: [SHARE, COMPARE],
  budget: [OVER],
  forecast: [COMING],
  subscriptions: [COUNT, FIRST, WHEN, LARGEST, COMPARE, COMING],
  investments: [['dividends', /\bdividendes?\b/], COMPARE, GAIN, INVESTED],
  crypto: [GAIN, INVESTED],
}

function firstRead<T>(text: string, read: Read<T>): T | null {
  return read.find(([, pattern]) => pattern.test(text))?.[0] ?? null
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
  'savings',
])

/** What a sum adds to a forecast: « je peux me permettre 300 € ? ». */
export const AFFORD: SaidMeasure = { measure: 'afford', per: null, by: null }

/** `text`: what is left once the days, amounts and accounts are read. */
export function readMeasure(intent: IntentId, text: string): SaidMeasure {
  const by = SORTED.has(intent) ? firstRead(text, ORDERED) : null
  const measure = firstRead(text, ASKED_OF[intent] ?? [])
  return {
    by,
    // « Quel mois j’ai le plus dépensé »: the order says it all.
    measure:
      by && (measure === 'largest' || measure === 'when') ? null : measure,
    per: by || measure === 'compare' ? null : firstRead(text, EACH),
  }
}
