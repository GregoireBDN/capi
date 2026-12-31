import { createRandom, dayIn, ddmm, workingDays } from './demo-calendar'
import type { Random } from './demo-calendar'
import { FUEL_RULES } from './demo-fuel'
import { MUSICLY_RULES } from './musicly'

/**
 * The demo's fictional catalogue: its rules, the merchants filed by hand,
 * the card label and the meal-voucher card's shops. Every name is made up.
 */

/** Sent each month from the checking account to the exchange (#296). */
const CRYPTO_MONTHLY_CENTS = 30_000

/** Own sequence for the meal-voucher card, so the bank data stays the same. */
const MEAL_VOUCHER_SEED = 0x7e57_0298
/** Face value of one titre-restaurant (one per working day). */
const MEAL_VOUCHER_FACE_CENTS = 900
const MEAL_VOUCHER_CREDIT_LABEL = 'Crédit titres-restaurant'
const MEAL_VOUCHER_SHOPS = [
  {
    label: 'Brasserie du Marché',
    slug: 'restaurants_cafes',
    min: 1_100,
    max: 2_400,
  },
  {
    label: 'Boulangerie Démo',
    slug: 'restaurants_cafes',
    min: 650,
    max: 1_200,
  },
  { label: 'Sushi Démo', slug: 'restaurants_cafes', min: 1_400, max: 2_200 },
  { label: 'Supérette Démo', slug: 'groceries', min: 900, max: 2_500 },
] as const
const CARD = 'CARTE 4242'

/**
 * The meal-voucher card (#298), entered by hand: the employer's credit on
 * the 2nd of each month (income), payments at restaurants and food shops
 * (expenses in their own categories) up to yesterday, never below zero nor
 * over the daily cap.
 */
function mealVoucherRows(
  months: readonly string[],
  yesterday: string,
  /** The card's daily cap (the API's). */
  capCents: number,
): {
  bookingDate: string
  amountCents: number
  label: string
  slug: string
}[] {
  const random = createRandom(MEAL_VOUCHER_SEED)
  const rows: ReturnType<typeof mealVoucherRows> = []
  let balance = 0
  for (const month of months) {
    const creditDay = dayIn(month, 2)
    if (creditDay > yesterday) break
    const creditCents = workingDays(month) * MEAL_VOUCHER_FACE_CENTS
    rows.push({
      bookingDate: creditDay,
      amountCents: creditCents,
      label: MEAL_VOUCHER_CREDIT_LABEL,
      slug: 'meal_vouchers',
    })
    balance += creditCents
    const payments = random.int(14, 17)
    const days = Array.from({ length: payments }, () => random.int(3, 28))
      .map((day) => dayIn(month, day))
      .filter((day) => day <= yesterday)
      .sort()
    const paidByDay = new Map<string, number>()
    for (const day of days) {
      const shop = random.pick(MEAL_VOUCHER_SHOPS)
      const cents = random.int(shop.min, shop.max)
      const paid = paidByDay.get(day) ?? 0
      if (cents > balance || paid + cents > capCents) continue
      paidByDay.set(day, paid + cents)
      balance -= cents
      rows.push({
        bookingDate: day,
        amountCents: -cents,
        label: shop.label,
        slug: shop.slug,
      })
    }
  }
  return rows
}

interface RuleSpec {
  pattern: string
  slug: string
  merchant?: string
  /** Destination account of the transfers it files (#296). */
  counterpart?: 'pea' | 'exchange'
}

/**
 * Created in this order; evaluated most specific first (#299), so `UBER EATS`
 * wins over `UBER` either way.
 */
const RULES: readonly RuleSpec[] = [
  { pattern: 'UBER EATS', slug: 'restaurants_cafes' },
  { pattern: 'UBER', slug: 'transport' },
  { pattern: 'CARREFOUR', slug: 'groceries' },
  { pattern: 'MONOPRIX', slug: 'groceries' },
  { pattern: 'PICARD', slug: 'groceries' },
  { pattern: 'NETFLIX', slug: 'leisure' },
  { pattern: 'SPOTIFY', slug: 'leisure' },
  ...MUSICLY_RULES,
  ...FUEL_RULES,
  { pattern: 'VIDEOPASS', slug: 'leisure' },
  { pattern: 'STREAMIO', slug: 'leisure', merchant: 'Streamio' },
  { pattern: 'NUAGEHOST', slug: 'digital', merchant: 'NuageHost VPS' },
  { pattern: 'SECURIX', slug: 'digital', merchant: 'Securix Antivirus' },
  { pattern: 'APPLE', slug: 'digital' },
  { pattern: 'BASIC FIT', slug: 'sport' },
  { pattern: 'FONCIA', slug: 'rent', merchant: 'Foncia' },
  { pattern: 'EDF', slug: 'energy' },
  { pattern: 'FREE MOBILE', slug: 'telecom' },
  { pattern: 'BOUYGUES TELECOM', slug: 'telecom' },
  { pattern: 'MAIF', slug: 'insurance', merchant: 'MAIF' },
  { pattern: 'GMF', slug: 'insurance', merchant: 'GMF Auto' },
  { pattern: 'EAU DE PARIS', slug: 'energy', merchant: 'Eau de Paris' },
  { pattern: 'DGFIP', slug: 'taxes', merchant: 'DGFiP' },
  { pattern: 'NAVIGO', slug: 'transport', merchant: 'Navigo' },
  { pattern: 'SNCF', slug: 'transport' },
  { pattern: 'SALAIRE ACME', slug: 'salary', merchant: 'Acme' },
  { pattern: 'PRIME ACME', slug: 'salary', merchant: 'Acme' },
  { pattern: 'VERS LIVRET A', slug: 'savings_transfer' },
  { pattern: 'DEPUIS LIVRET A', slug: 'internal_transfer' },
  {
    pattern: 'VERS PEA',
    slug: 'investment_transfer',
    counterpart: 'pea',
  },
  {
    pattern: 'VERS BINANCE',
    slug: 'investment_transfer',
    counterpart: 'exchange',
  },
  {
    pattern: 'DEPUIS COMPTE COURANT',
    slug: 'savings_transfer',
  },
  {
    pattern: 'VERS COMPTE COURANT',
    slug: 'internal_transfer',
  },
  { pattern: 'COTIS EUROCOMPTE', slug: 'bank_fees' },
  { pattern: 'RETRAIT DAB', slug: 'cash_withdrawal' },
  // Refunds (#1834): filed in what they pay back.
  { pattern: 'CPAM', slug: 'health', merchant: 'CPAM' },
  { pattern: 'CAMILLE MARTIN', slug: 'rent', merchant: 'Camille' },
  { pattern: 'CAF DE PARIS', slug: 'benefits', merchant: 'CAF' },
  { pattern: 'ALEX DUPONT', slug: 'restaurants_cafes', merchant: 'Alex' },
  { pattern: 'PIZZERIA', slug: 'restaurants_cafes' },
  { pattern: 'PHARMACIE', slug: 'health' },
  { pattern: 'FNAC', slug: 'shopping' },
  { pattern: 'DECATHLON', slug: 'shopping' },
  { pattern: 'AMAZON', slug: 'shopping' },
  { pattern: 'UGC', slug: 'leisure' },
]

/**
 * Category of merchants no rule knows: filed by hand in older months, left
 * in the review queue when booked in the last `REVIEW_WINDOW_DAYS`.
 */
const HAND_FILED: Readonly<Record<string, string>> = {
  BIOCOOP: 'groceries',
  'LE PETIT BISTROT': 'restaurants_cafes',
  'CAFE DES ARTS': 'restaurants_cafes',
  'SUSHI KYO': 'restaurants_cafes',
  'KIOSQUE 42': 'leisure',
  DARTY: 'shopping',
  'AIR FRANCE': 'travel',
  'DR MARTIN': 'health',
  'M DUPONT': 'shared_expenses',
  INTERETS: 'other_income',
}
const REVIEW_WINDOW_DAYS = 21

const CITIES = ['PARIS', 'PARIS', 'PARIS', 'LYON', 'NANTES'] as const

// --- Rows -------------------------------------------------------------------

interface DraftRow {
  bookingDate: string
  amountCents: number
  rawLabel: string
  /** Key of `HAND_FILED` when no rule is expected to match. */
  handKey?: string
  isOneOff?: boolean
  note?: string
  /** Signed parts, by category slug. */
  split?: { slug: string; amountCents: number }[]
}

/** A card payment: its city drawn after its date and amount. */
interface CardPayment extends Partial<DraftRow> {
  date: string
  merchant: string
  amountCents: number
}

function card(
  random: Random,
  { date, merchant, amountCents, ...extra }: CardPayment,
): DraftRow {
  const city = random.chance(0.6) ? `${random.pick(CITIES)} ` : ''
  return {
    bookingDate: date,
    amountCents,
    rawLabel: `PAIEMENT CB ${ddmm(date)} ${city}${merchant} ${CARD}`,
    ...extra,
  }
}

export {
  card,
  CARD,
  CRYPTO_MONTHLY_CENTS,
  HAND_FILED,
  mealVoucherRows,
  REVIEW_WINDOW_DAYS,
  RULES,
  type DraftRow,
}
