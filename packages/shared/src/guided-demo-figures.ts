import { FAMILY_COLORS } from './palette'

/**
 * What the guided demo shows (#1913), the same on the web and in the phone
 * app: made-up figures, fixed, so that nothing is asked of the server and
 * the demo is never empty on the first days of a month.
 */

interface DemoCategory {
  name: string
  color: string
  /** As a category's own (`CATEGORY_ICON_LABELS`). */
  icon: string
}

export const DEMO_CATEGORIES = {
  groceries: {
    name: 'Courses',
    color: FAMILY_COLORS.eating,
    icon: 'shopping-cart',
  },
  restaurants: {
    name: 'Restaurants',
    color: FAMILY_COLORS.eating,
    icon: 'utensils',
  },
  housing: { name: 'Logement', color: FAMILY_COLORS.home, icon: 'house' },
  transport: {
    name: 'Transport',
    color: FAMILY_COLORS.moving,
    icon: 'train-front',
  },
  leisure: { name: 'Loisirs', color: FAMILY_COLORS.leisure, icon: 'ticket' },
  health: { name: 'Santé', color: FAMILY_COLORS.leisure, icon: 'heart-pulse' },
  income: { name: 'Revenu', color: FAMILY_COLORS.income, icon: 'banknote' },
} as const satisfies Record<string, DemoCategory>
export type DemoCategoryKey = keyof typeof DEMO_CATEGORIES

/** A line of a list: its words, its category, its amount. */
export interface DemoRow {
  label: string
  category: DemoCategoryKey
  /** Under the label in place of the category's name. */
  note?: string
  cents: number
}

/** The statement given in the first step: its name, what is read in it. */
export const DEMO_STATEMENT = {
  file: 'releve-decembre.csv',
  other: 'photo-vacances.jpg',
  read: 62,
}

/** What comes out of it, sorted one after the other. */
export const DEMO_SORTED: readonly DemoRow[] = [
  { label: 'Supermarché', category: 'groceries', cents: -6420 },
  { label: 'Loyer', category: 'housing', cents: -68500 },
  { label: 'Train', category: 'transport', cents: -3200 },
  { label: 'Cinéma', category: 'leisure', cents: -1150 },
]

/** The month's operations; the baker's start without a category. */
export const DEMO_BAKERY = 'Boulangerie Lou'
export const DEMO_OPERATIONS: readonly DemoRow[] = [
  { label: DEMO_BAKERY, category: 'groceries', cents: -640 },
  { label: 'Pizzeria Nino', category: 'restaurants', cents: -4800 },
  { label: DEMO_BAKERY, category: 'groceries', cents: -320 },
  { label: 'Train', category: 'transport', cents: -3200 },
  { label: DEMO_BAKERY, category: 'groceries', cents: -510 },
  { label: 'Salaire', category: 'income', cents: 215000 },
]

/** The categories offered for the baker, the right one first. */
export const DEMO_CHOICES = [
  'groceries',
  'restaurants',
  'housing',
  'transport',
  'leisure',
  'health',
] as const satisfies readonly DemoCategoryKey[]

/** The month's spending by category, the largest first. */
export const DEMO_SPENDING = [
  { category: 'housing', cents: 68500 },
  { category: 'groceries', cents: 21200 },
  { category: 'restaurants', cents: 9600 },
  { category: 'transport', cents: 5400 },
  { category: 'leisure', cents: 3800 },
] as const satisfies readonly { category: DemoCategoryKey; cents: number }[]
export const DEMO_SPENT_CENTS = 108500

export interface DemoBudget {
  category: DemoCategoryKey
  spentCents: number
  limitCents: number
}

/** The budget the assistant writes, and what is left of it. */
export const DEMO_BUDGETS: readonly DemoBudget[] = [
  { category: 'groceries', spentCents: 21200, limitCents: 35000 },
  { category: 'restaurants', spentCents: 9600, limitCents: 15000 },
  { category: 'transport', spentCents: 5400, limitCents: 12000 },
  { category: 'leisure', spentCents: 3800, limitCents: 12000 },
]
export const DEMO_BUDGET_LEFT_CENTS = 34000

/** The envelope it makes: so much a month until its day, line by line. */
export const DEMO_ENVELOPE = {
  label: 'Lisbonne',
  icon: 'plane',
  color: FAMILY_COLORS.moving,
  targetCents: 60000,
  monthCents: 10000,
  /** The months it takes, an equal part of the way to the flag each. */
  months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin'],
  lines: [
    { label: 'Logement', icon: 'house', cents: 22000 },
    { label: 'Avion', icon: 'plane', cents: 17000 },
    { label: 'Repas', icon: 'utensils', cents: 12000 },
    { label: 'Visites', icon: 'ticket', cents: 6000 },
    { label: 'Pastéis de nata', icon: 'coffee', cents: 3000 },
  ],
} as const

/** How the month ends: what is there, what is to come. */
export const DEMO_MONTH_END = {
  cents: 65000,
  rows: [
    { label: 'Sur le compte', icon: 'landmark', cents: 124000 },
    { label: 'Factures', icon: 'receipt', cents: -39000 },
    { label: 'Courses, sorties…', icon: 'shopping-cart', cents: -20000 },
  ],
} as const
/** The restaurants of six months, the last one under way. */
export const DEMO_RESTAURANTS = {
  cents: 78600,
  since: 'dépensés depuis juillet',
  months: [
    { label: 'juil.', cents: 11800 },
    { label: 'août', cents: 17400 },
    { label: 'sept.', cents: 12600 },
    { label: 'oct.', cents: 14200 },
    { label: 'nov.', cents: 13000 },
    { label: 'déc.', cents: 9600 },
  ],
} as const

/** The expense shared in the fifth step, and who it can be shared with. */
export const DEMO_SHARED = {
  label: 'Pizzeria Nino',
  cents: 4800,
  partCents: 2400,
}
export const DEMO_FRIENDS = ['Camille', 'Sam', 'Alex'] as const
/** What one owes the second of them, under what the first one owes. */
export const DEMO_DEBT_CENTS = 1200

/** What everything one has is made of. */
export const DEMO_WORTH_PARTS = [
  { label: 'Livret', tone: 'chart1' },
  { label: 'Assurance vie', tone: 'chart7' },
  { label: 'Compte', tone: 'primaryDeep' },
] as const

/** The year behind it: each part's value a month, in the order above. */
const PARTS: readonly (readonly [number, number, number])[] = [
  [5600, 3100, 1100],
  [5900, 3250, 1250],
  [6200, 3600, 1100],
  [6600, 4200, 1300],
  [6900, 3750, 1150],
  [7200, 4400, 1300],
  [7500, 4700, 1200],
  [7700, 5050, 1150],
  [8000, 5350, 1250],
  [8400, 5500, 1200],
  [8800, 5800, 1300],
  [9200, 6140, 1240],
]
const WORTH = PARTS.map((parts) => parts.reduce((sum, euros) => sum + euros))
const MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
]
/** The month the demo is in: December, the last of the curve. */
export const DEMO_LAST_MONTH = WORTH.length - 1
/** The month the finger goes back to. */
export const DEMO_PAST_MONTH = 3

/** The curve's room; the apps stretch it to theirs. */
export const DEMO_CURVE = { width: 300, height: 128 }
/** Its lowest and highest points, as shares of that room from the top. */
const LOW = 0.92
const HIGH = 0.08

export interface DemoWorthPoint {
  month: string
  cents: number
  /** What each of `DEMO_WORTH_PARTS` was worth then: together, `cents`. */
  partsCents: readonly number[]
  /** Where it is on the curve, as shares of its room from the top left. */
  x: number
  y: number
}

/** The worth at the end of each month, and its place on the curve. */
export const DEMO_WORTH: readonly DemoWorthPoint[] = WORTH.map((euros, at) => {
  const share = (euros - WORTH[0]) / (WORTH[DEMO_LAST_MONTH] - WORTH[0])
  return {
    month: MONTHS[at],
    cents: euros * 100,
    partsCents: PARTS[at].map((part) => part * 100),
    x: at / DEMO_LAST_MONTH,
    y: LOW - share * (LOW - HIGH),
  }
})

/** The curve as a path in `DEMO_CURVE`, and the pale area under it. */
export const DEMO_CURVE_PATH = DEMO_WORTH.map(({ x, y }, at) => {
  const left = (x * DEMO_CURVE.width).toFixed(1)
  const top = (y * DEMO_CURVE.height).toFixed(1)
  return `${at === 0 ? 'M' : 'L'}${left} ${top}`
}).join(' ')
export const DEMO_CURVE_AREA = `${DEMO_CURVE_PATH} L${DEMO_CURVE.width} ${DEMO_CURVE.height} L0 ${DEMO_CURVE.height}Z`
