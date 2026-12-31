import { addDays } from '#/common/calendar'
import { fuelFills } from './demo-fuel'
import { musiclyCharge } from './musicly'
import { dayIn, ddmm } from './demo-calendar'
import type { Random } from './demo-calendar'
import { card, CARD, CRYPTO_MONTHLY_CENTS } from './demo-catalogue'
import type { DraftRow } from './demo-catalogue'

/**
 * The checking account's and the Livret A's rows of one month. The dice are
 * drawn in a fixed order: keep each section's order when changing one.
 */

interface MonthSpec {
  month: string
  /** The month's position from the first demo month. */
  index: number
  /** How many demo months there are. */
  months: number
  random: Random
}

interface Month extends MonthSpec {
  /** 0 for the last demo month. */
  fromEnd: number
  monthNumber: number
  winter: boolean
  rows: DraftRow[]
}

type Draft = Omit<DraftRow, 'bookingDate'>

/** Adds a row on `day` of the month. */
function add(m: Month, day: number, row: Draft): void {
  m.rows.push({ bookingDate: dayIn(m.month, day), ...row })
}

/** A card payment label on `day` of the month, no city. */
function cb(m: Month, day: number, merchant: string): Draft {
  const date = dayIn(m.month, day)
  return {
    amountCents: 0,
    rawLabel: `PAIEMENT CB ${ddmm(date)} ${merchant} ${CARD}`,
  }
}

/** A random day of the month, 1 to 28. */
function anyDay(m: Month): string {
  return dayIn(m.month, m.random.int(1, 28))
}

/** Checking-account rows of one month, in booking order within each day. */
function checkingMonth(spec: MonthSpec): DraftRow[] {
  const monthNumber = Number(spec.month.slice(5, 7))
  const m: Month = {
    ...spec,
    rows: fuelFills(spec.month, spec.index),
    monthNumber,
    winter: [11, 12, 1, 2, 3].includes(monthNumber),
    fromEnd: spec.months - 1 - spec.index,
  }
  homeRows(m)
  subscriptionRows(m)
  yearlyRows(m)
  payRows(m)
  everydayRows(m)
  errandRows(m)
  oneOffRows(m)
  return m.rows
}

/** Rent, housing benefit and its shares, energy, bank fee, phones. */
function homeRows(m: Month): void {
  add(m, 1, { amountCents: -95_000, rawLabel: 'PRLV SEPA FONCIA LOYER' })
  // The housing benefit, half of it Camille's (#950).
  add(m, 6, {
    amountCents: 24_600,
    rawLabel: 'VIR CAF DE PARIS ALLOCATION LOGEMENT',
  })
  // Money owed (#359), no random draws: Camille pays half the rent back on
  // the 5th of the last 4 months; last month's dinner, Alex paid his share.
  if (m.fromEnd <= 3) {
    add(m, 5, {
      amountCents: 47_500,
      rawLabel: 'VIR SEPA CAMILLE MARTIN LOYER',
    })
  }
  if (m.fromEnd === 1) {
    add(m, 14, { ...cb(m, 14, 'PIZZERIA NAPOLI'), amountCents: -9_000 })
    add(m, 18, { amountCents: 3_000, rawLabel: 'VIR SEPA ALEX DUPONT RESTO' })
  }
  add(m, 3, {
    amountCents: -(m.winter
      ? m.random.int(8_200, 9_800)
      : m.random.int(4_800, 6_200)),
    rawLabel: 'PRLV SEPA EDF CLIENTS PARTICULIERS',
  })
  add(m, 4, { amountCents: -890, rawLabel: 'F COTIS EUROCOMPTE' })
  add(m, 5, { amountCents: -1_999, rawLabel: 'PRLV SEPA FREE MOBILE' })
  add(m, 6, { amountCents: -2_799, rawLabel: 'PRLV SEPA BOUYGUES TELECOM' })
}

/** Monthly subscriptions, a price rise, one through PayPal, one cancelled. */
function subscriptionRows(m: Month): void {
  // Price rise four months before the end, for the price-change views.
  add(m, 7, {
    ...cb(m, 7, 'NETFLIX.COM'),
    amountCents: m.fromEnd >= 4 ? -1_349 : -1_499,
  })
  add(m, 10, {
    amountCents: -3_850,
    rawLabel: 'PRLV SEPA MAIF ASSURANCE HABITATION',
  })
  m.rows.push(musiclyCharge(m.month, m.fromEnd))
  add(m, 12, { ...cb(m, 12, 'SPOTIFY'), amountCents: -1_199 })
  // Started last month (#784): too few charges for the detector, paid
  // twice at the same price, so offered in « Pas suivis » (#1772).
  if (m.fromEnd <= 1) {
    add(m, 4, { amountCents: -899, rawLabel: 'PRLV SEPA STREAMIO EUROPE DEMO' })
  }
  // Through PayPal (#773): a 9,99 € plan, some months another purchase.
  const paypal = 'PRLV SEPA PAYPAL EUROPE S.A.R.L. ET CIE DEMO'
  add(m, 17, { amountCents: -999, rawLabel: paypal })
  if (m.fromEnd % 3 === 1) {
    add(m, 22, { amountCents: -(2_350 + m.fromEnd * 410), rawLabel: paypal })
  }
  // Two subscriptions under Apple's one name (#1832): storage every month,
  // and a yearly one paid once, last month, left to follow.
  const apple = 'CORK APPLE COM/BILL'
  add(m, 21, { ...cb(m, 21, apple), amountCents: -299 })
  if (m.fromEnd === 1) {
    add(m, 24, { ...cb(m, 24, apple), amountCents: -9_900 })
  }
  // Cancelled (« Résilier ») after last month's charge: none this month.
  if (m.fromEnd >= 1) {
    add(m, 13, { ...cb(m, 13, 'PARIS VIDEOPASS'), amountCents: -999 })
  }
}

/** Charged every year or quarter, and prepaid plans. */
function yearlyRows(m: Month): void {
  const { fromEnd } = m
  // Charged every year or quarter (#439): confirmed, they become prepaid
  // for 12 or 3 months. Car insurance, last paid a month ago; water, whose
  // renewal is due at the end of this month (its reminder shows).
  if (fromEnd === 13 || fromEnd === 1) {
    add(m, 9, {
      amountCents: -42_000,
      rawLabel: 'PRLV SEPA GMF ASSURANCE AUTO',
    })
  }
  if (fromEnd > 0 && fromEnd % 3 === 0 && fromEnd <= 12) {
    add(m, 27, { amountCents: -8_400, rawLabel: 'PRLV SEPA EAU DE PARIS' })
  }
  // Yearly fees left to review (#439, « Payé chaque année ? »): a club paid
  // 3 weeks later than last year (too late to detect), a first membership.
  const club = 'PRLV SEPA CLUB ALPIN ADHESION'
  if (fromEnd === 13) add(m, 2, { amountCents: -7_500, rawLabel: club })
  if (fromEnd === 1) {
    add(m, 23, { amountCents: -7_800, rawLabel: club })
    add(m, 6, {
      amountCents: -12_000,
      rawLabel: 'PRLV SEPA ASSOC TENNIS COTISATION',
    })
  }
  // Prepaid subscriptions (#314), declared after the detection: a VPS paid
  // for 24 months, and an antivirus paid for 12 whose renewal is due at the
  // end of this month (its reminder shows).
  if (fromEnd === 10) {
    add(m, 8, { ...cb(m, 8, 'NUAGEHOST VPS'), amountCents: -18_000 })
  }
  if (fromEnd === 12) {
    add(m, 28, { ...cb(m, 28, 'SECURIX ANTIVIRUS'), amountCents: -5_999 })
  }
}

/** Tax, gym, pass, salary and bonus, savings and crypto transfers. */
function payRows(m: Month): void {
  add(m, 15, {
    amountCents: -18_500,
    rawLabel: 'PRLV SEPA DGFIP IMPOT PRELEVEMENT A LA SOURCE',
  })
  add(m, 16, { amountCents: -2_999, rawLabel: 'PRLV SEPA BASIC FIT' })
  add(m, 20, { amountCents: -8_880, rawLabel: 'PRLV SEPA NAVIGO ANNUEL' })
  add(m, 27, { amountCents: 298_500, rawLabel: 'VIR SEPA SALAIRE ACME' })
  if (m.monthNumber === 12) {
    add(m, 27, {
      amountCents: 150_000,
      rawLabel: 'VIR SEPA PRIME ACME',
      isOneOff: true,
      note: 'Prime de fin d’année',
    })
  }
  add(m, 28, { amountCents: -40_000, rawLabel: 'VIR SEPA VERS LIVRET A' })
  add(m, 28, { amountCents: -20_000, rawLabel: 'VIR SEPA VERS PEA' })
  // Crypto bought on the exchange (#296): 300 € sent each month.
  add(m, 4, {
    amountCents: -CRYPTO_MONTHLY_CENTS,
    rawLabel: 'VIR SEPA VERS BINANCE',
  })
}

/** Everyday spending: groceries, restaurants, rides. */
function everydayRows(m: Month): void {
  const { random } = m
  const groceries = ['CARREFOUR MARKET', 'MONOPRIX', 'PICARD', 'BIOCOOP']
  for (let i = random.int(7, 10); i > 0; i--) {
    const merchant = random.pick(groceries)
    m.rows.push(
      card(random, {
        date: anyDay(m),
        merchant,
        amountCents: -random.int(1_500, 9_500),
        handKey: merchant === 'BIOCOOP' ? 'BIOCOOP' : undefined,
      }),
    )
  }
  const restaurants = ['LE PETIT BISTROT', 'CAFE DES ARTS', 'SUSHI KYO']
  for (let i = random.int(4, 7); i > 0; i--) {
    const date = anyDay(m)
    if (random.chance(0.3)) {
      const amountCents = -random.int(1_800, 3_500)
      m.rows.push(card(random, { date, merchant: 'UBER EATS', amountCents }))
    } else {
      const merchant = random.pick(restaurants)
      const amountCents = -random.int(1_200, 4_500)
      m.rows.push(
        card(random, { date, merchant, amountCents, handKey: merchant }),
      )
    }
  }
  for (let i = random.int(1, 3); i > 0; i--) {
    const date = anyDay(m)
    const amountCents = -random.int(1_200, 2_800)
    m.rows.push(card(random, { date, merchant: 'UBER TRIP', amountCents }))
  }
}

/** Train, shops, cinema, papers, pharmacy, doctor, cash. */
function errandRows(m: Month): void {
  const { random } = m
  if (m.index % 2 === 1) {
    const date = anyDay(m)
    const amountCents = -random.int(4_500, 9_800)
    m.rows.push(card(random, { date, merchant: 'SNCF CONNECT', amountCents }))
  }
  const shops = ['FNAC', 'DECATHLON', 'AMAZON.FR']
  for (let i = random.int(1, 3); i > 0; i--) {
    const date = anyDay(m)
    const merchant = random.pick(shops)
    const amountCents = -random.int(1_500, 8_000)
    m.rows.push(card(random, { date, merchant, amountCents }))
  }
  m.rows.push(
    card(random, {
      date: anyDay(m),
      merchant: 'UGC CINE CITE',
      amountCents: -1_150,
    }),
  )
  if (random.chance(0.6)) {
    const date = anyDay(m)
    const amountCents = -random.int(400, 1_200)
    m.rows.push(
      card(random, {
        date,
        merchant: 'KIOSQUE 42',
        amountCents,
        handKey: 'KIOSQUE 42',
      }),
    )
  }
  if (random.chance(0.5)) {
    const date = anyDay(m)
    const amountCents = -random.int(800, 2_500)
    m.rows.push(
      card(random, { date, merchant: 'PHARMACIE DU CENTRE', amountCents }),
    )
  }
  healthAndCashRows(m)
}

/** A doctor every third month (half paid back), cash every other month. */
function healthAndCashRows(m: Month): void {
  const { random } = m
  if (m.index % 3 === 0) {
    const date = dayIn(m.month, random.int(1, 25))
    m.rows.push(
      card(random, {
        date,
        merchant: 'DR MARTIN',
        amountCents: -3_000,
        handKey: 'DR MARTIN',
      }),
      {
        bookingDate: addDays(date, 3),
        amountCents: 2_100,
        rawLabel: 'VIR SEPA CPAM PARIS REMBOURSEMENT',
      },
    )
  }
  if (m.index % 2 === 0) {
    const date = anyDay(m)
    m.rows.push({
      bookingDate: date,
      amountCents: -4_000,
      rawLabel: `RETRAIT DAB ${ddmm(date)} PARIS ${CARD}`,
    })
  }
}

/** One-offs, a withdrawal from the Livret A, a split, a shared refund. */
function oneOffRows(m: Month): void {
  const { random, fromEnd } = m
  if (fromEnd === 7) {
    const date = dayIn(m.month, 9)
    m.rows.push(
      {
        bookingDate: date,
        amountCents: 100_000,
        rawLabel: 'VIR SEPA DEPUIS LIVRET A',
      },
      card(random, {
        date,
        merchant: 'DARTY',
        amountCents: -64_900,
        handKey: 'DARTY',
        isOneOff: true,
        note: 'Lave-linge',
      }),
    )
  }
  if (fromEnd === 4) {
    m.rows.push(
      card(random, {
        date: dayIn(m.month, 14),
        merchant: 'AIR FRANCE',
        amountCents: -42_000,
        handKey: 'AIR FRANCE',
        isOneOff: true,
        note: 'Billets pour l’été',
      }),
    )
  }
  if (fromEnd === 1) {
    m.rows.push(
      card(random, {
        date: dayIn(m.month, 18),
        merchant: 'AMAZON.FR',
        amountCents: -12_000,
        split: [
          { slug: 'shopping', amountCents: -8_000 },
          { slug: 'gifts', amountCents: -4_000 },
        ],
        note: 'Dont un cadeau d’anniversaire',
      }),
    )
  }
  if (fromEnd === 0) {
    add(m, 2, {
      amountCents: 2_500,
      rawLabel: 'VIR SEPA M DUPONT REMBOURSEMENT COURSES',
      handKey: 'M DUPONT',
    })
  }
}

/** Livret A rows of one month: the checking side's transfers, mirrored. */
function savingsMonth(
  month: string,
  index: number,
  months: number,
): DraftRow[] {
  const rows: DraftRow[] = [
    {
      bookingDate: dayIn(month, 28),
      amountCents: 40_000,
      rawLabel: 'VIR SEPA DEPUIS COMPTE COURANT',
    },
  ]
  if (months - 1 - index === 7) {
    rows.push({
      bookingDate: dayIn(month, 9),
      amountCents: -100_000,
      rawLabel: 'VIR SEPA VERS COMPTE COURANT',
    })
  }
  if (month.slice(5, 7) === '12') {
    rows.push({
      bookingDate: dayIn(month, 31),
      amountCents: 21_850,
      rawLabel: `INTERETS ${month.slice(0, 4)}`,
      handKey: 'INTERETS',
    })
  }
  return rows
}

export { checkingMonth, savingsMonth }
