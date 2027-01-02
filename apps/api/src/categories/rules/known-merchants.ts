import { foldForMatch } from '#/common/fold-for-match'
import type { DEFAULT_CATEGORIES } from '#/database/default-categories/default-categories'

/**
 * Capi's own list (#1567, the owner's « Capi range tout seul », 2027-01-02):
 * well-known names and the usual words of a label, each with the default
 * category it is filed in when no rule of the user matches. It is never
 * stored as rules, and a category given by hand or by a rule always wins.
 *
 * - Whole words, case, accents and punctuation ignored (`foldForMatch`).
 * - The longest entry found wins (« uber eats » over « uber »), then the
 *   first in the list.
 * - A name that is also a town, a first name or an everyday word stays out
 *   (Orange, Paul, Action, Total): a wrong category is worse than none.
 * - Public names only: never one read in a real statement.
 */
type Slug = (typeof DEFAULT_CATEGORIES)[number]['slug']

/** What looks like an entry and is not one: left without a category. */
const NOT_ONE = [
  'assurance vie',
  'assurance maladie',
  'hotel de ville',
  'loyer percu',
]

/** Money out, paid by card or by direct debit. */
const PAID: Partial<Record<Slug, readonly string[]>> = {
  health: [
    'pharmacie',
    'parapharmacie',
    'pharmacie du carrefour',
    'doctolib',
    'dentiste',
    'opticien',
    'medecin',
    'hopital',
    'kinesitherapeute',
  ],
  transport: [
    'sncf',
    'ouigo',
    'trainline',
    'ratp',
    'navigo',
    'velib',
    'uber',
    'heetch',
    'taxi',
    'taxis',
    'blablacar',
    'flixbus',
    'autoroute',
    'autoroutes',
    'aprr',
    'sanef',
    'peage',
    'parking',
    'effia',
    'station service',
    'carburant',
    'carburants',
    'totalenergies',
    'total access',
    'esso',
    'shell',
    'avia',
    'carrefour station',
    'carrefour carburant',
    'leclerc carburant',
    'auchan carburant',
    'intermarche station',
    'intermarche carburant',
  ],
  groceries: [
    'carrefour',
    'leclerc',
    'auchan',
    'lidl',
    'aldi',
    'intermarche',
    'monoprix',
    'franprix',
    'picard',
    'super u',
    'hyper u',
    'u express',
    'geant casino',
    'petit casino',
    'super casino',
    'casino shop',
    'casino supermarche',
    'biocoop',
    'naturalia',
    'bio c bon',
    'la vie claire',
    'grand frais',
    'cora',
    'netto',
    'leader price',
    'supermarche',
    'hypermarche',
    'superette',
    'epicerie',
    'boucherie',
    'fromagerie',
    'primeur',
  ],
  restaurants_cafes: [
    'uber eats',
    'ubereats',
    'deliveroo',
    'just eat',
    'mcdonalds',
    'mcdonald s',
    'mc donald s',
    'mc donalds',
    'mcdo',
    'burger king',
    'kfc',
    'five guys',
    'subway',
    'starbucks',
    'dominos',
    'domino s pizza',
    'buffalo grill',
    'flunch',
    'pret a manger',
    'brioche doree',
    'too good to go',
    'restaurant',
    'brasserie',
    'bistrot',
    'pizzeria',
    'creperie',
    'kebab',
    'sushi',
    'cafe',
    'boulangerie',
    'artisan boulanger',
    'patisserie',
  ],
  energy: [
    'edf',
    'engie',
    'veolia',
    'suez',
    'saur',
    'eau de paris',
    'ekwateur',
    'octopus energy',
    'totalenergies electricite',
    'totalenergies electricite et gaz',
  ],
  telecom: [
    'sfr',
    'sosh',
    'free mobile',
    'free telecom',
    'freebox',
    'bouygues telecom',
    'orange sa',
    'orange mobile',
    'prixtel',
    'nrj mobile',
    'la poste mobile',
    'telecom',
    'forfait mobile',
  ],
  insurance: [
    'maif',
    'macif',
    'maaf',
    'matmut',
    'gmf',
    'axa',
    'groupama',
    'allianz',
    'generali',
    'direct assurance',
    'mutuelle',
    'assurance',
    'assurances',
  ],
  sport: [
    'basic fit',
    'fitness park',
    'keep cool',
    'on air fitness',
    'neoness',
    'orange bleue',
    'l orange bleue',
    'salle de sport',
    'fitness',
  ],
  leisure: [
    'netflix',
    'spotify',
    'deezer',
    'disney plus',
    'canal plus',
    'prime video',
    'amazon prime',
    'audible',
    'cinema',
    'ugc',
    'pathe',
    'gaumont',
    'ticketmaster',
    'fnac spectacles',
    'steam',
    'playstation',
    'nintendo',
    'xbox',
  ],
  digital: [
    'apple com bill',
    'icloud',
    'google one',
    'google storage',
    'dropbox',
    'openai',
    'chatgpt',
    'claude ai',
    'microsoft',
    'adobe',
    'ovh',
    'canva',
    'nordvpn',
  ],
  shopping: [
    'amazon',
    'cdiscount',
    'fnac',
    'darty',
    'ikea',
    'decathlon',
    'zalando',
    'vinted',
    'shein',
    'temu',
    'aliexpress',
    'leroy merlin',
    'castorama',
    'sephora',
    'zara',
    'kiabi',
    'primark',
  ],
  travel: [
    'airbnb',
    'abritel',
    'booking com',
    'hotel',
    'ryanair',
    'easyjet',
    'air france',
    'transavia',
    'vueling',
  ],
  cash_withdrawal: ['retrait dab', 'retrait', 'retrait especes', 'dab'],
  bank_fees: [
    'cotisation carte',
    'frais bancaires',
    'frais de tenue de compte',
    'frais tenue de compte',
    'commission d intervention',
  ],
}

/** Money out, a transfer included: words that say what it pays. */
const PAID_ANYHOW: Partial<Record<Slug, readonly string[]>> = {
  rent: ['loyer', 'foncia', 'citya'],
  taxes: [
    'dgfip',
    'impot',
    'impots',
    'tresor public',
    'direction generale des finances publiques',
  ],
}

/**
 * A transfer to or from a savings account, both ways: a move of one's own
 * money, never an expense nor an income. In a transfer's label only: « INTERETS
 * LIVRET A » is an income.
 */
const MOVED: Partial<Record<Slug, readonly string[]>> = {
  savings_transfer: [
    'livret a',
    'livret epargne',
    'livret bleu',
    'livret jeune',
    'livret developpement durable',
    'vers livret',
    'depuis livret',
    'ldds',
  ],
}

/**
 * Money in. A shop's name says nothing there: it may be a refund, or the
 * salary of someone who works there.
 */
const RECEIVED: Partial<Record<Slug, readonly string[]>> = {
  salary: ['salaire', 'salaires'],
  benefits: ['caf', 'allocations familiales', 'france travail', 'pole emploi'],
}

interface Entry {
  words: string
  slug: Slug | null
}

const entriesOf = (list: Partial<Record<Slug, readonly string[]>>): Entry[] =>
  Object.entries(list).flatMap(([slug, names]) =>
    names.map((words) => ({ words, slug: slug as Slug })),
  )

/** Longest first; a stable sort keeps the list's order between equals. */
const longestFirst = (entries: Entry[]) =>
  entries.sort((a, b) => b.words.length - a.words.length)

const LOOKALIKES = NOT_ONE.map((words): Entry => ({ words, slug: null }))
const ANYHOW = [...LOOKALIKES, ...entriesOf(PAID_ANYHOW)]
const OUT = {
  transfer: longestFirst([...ANYHOW, ...entriesOf(MOVED)]),
  other: longestFirst([...ANYHOW, ...entriesOf(PAID)]),
}
const IN = {
  transfer: longestFirst([...entriesOf(RECEIVED), ...entriesOf(MOVED)]),
  other: longestFirst(entriesOf(RECEIVED)),
}

/** « VIR », « VIR INST », « VIREMENT … »: its words may be a person's name. */
const TRANSFER = /(^| )(vir|virement)( |$)/

/** The default category Capi knows for a label, or null. */
export function knownCategory(
  rawLabel: string,
  amountCents: number,
): Slug | null {
  const label = foldForMatch(rawLabel)
  const text = ` ${label} `
  const entries = (amountCents > 0 ? IN : OUT)[
    TRANSFER.test(label) ? 'transfer' : 'other'
  ]
  return entries.find(({ words }) => text.includes(` ${words} `))?.slug ?? null
}
