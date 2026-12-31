import { addDays, parisToday } from '#/common/calendar'
import { DAY_MS } from '#/common/durations'
import {
  DEMO_BANK_PROVIDER,
  demoAccountRef,
  demoConsentRef,
} from '#/database/demo/connected-bank'
import {
  type BankConnector,
  BankConnectorError,
  type BankConsent,
  type BankOperation,
  type ConnectableBank,
  type ConsentAsk,
  type DayRange,
  type OperationsRead,
} from '../bank-connector'
import type { DemoHistory } from './demo-history'

const CONSENT_DAYS = 180
const BANKS = [
  'BNP Paribas',
  'BoursoBank',
  'Caisse d’Épargne',
  'CIC',
  'Crédit Agricole',
  'Crédit Mutuel',
  'La Banque Postale',
  'Société Générale',
]

/** One made-up operation for most days, the same at every read. */
const DAILY: ReadonlyArray<[cents: number, merchant: string] | null> = [
  [-1_240, 'BOULANGERIE PAIN DORE'],
  [-4_385, 'CARREFOUR MARKET'],
  null,
  [-2_190, 'PHARMACIE DU PARC'],
  [-890, 'CAFE DU PORT'],
  [-6_720, 'TOTAL ACCESS'],
  [-3_150, 'PIZZERIA NAPOLI'],
]

/**
 * Days after the files' last one: a repayment and a subscription, for Capi to
 * ask about while the statement is checked (#1833). The demo data knows both.
 */
const TO_ASK: ReadonlyArray<[after: number, cents: number, label: string]> = [
  [2, 47_500, 'VIR SEPA CAMILLE MARTIN LOYER'],
  [3, -2_999, 'PRLV SEPA BASIC FIT'],
]

/** Among the days the files hold: one operation the bank lacks, one it adds. */
const MISSING_EVERY_DAYS = 23
const EXTRA_EVERY_DAYS = 47

/**
 * A bank that does not exist, to try the screens on staging and previews
 * (#1314). It asks nothing and keeps nothing: its page sends the user
 * straight back, and its accounts are read from their references.
 */
export class DemoBankConnector implements BankConnector {
  readonly provider = DEMO_BANK_PROVIDER

  constructor(
    private readonly history: DemoHistory = () => Promise.resolve([]),
  ) {}

  listBanks(country: string): Promise<ConnectableBank[]> {
    return Promise.resolve(
      BANKS.map((name) => ({ name, country, maxConsentDays: CONSENT_DAYS })),
    )
  }

  startConsent(ask: ConsentAsk): Promise<{ url: string }> {
    const url = new URL(ask.redirectUrl)
    url.searchParams.set('state', ask.state)
    url.searchParams.set('code', ask.bank.name)
    return Promise.resolve({ url: url.toString() })
  }

  finishConsent(code: string): Promise<BankConsent> {
    const account = (kind: 'checking' | 'savings') => {
      const ref = demoAccountRef(code, kind)
      return { ref, stableRef: ref, kind, currency: 'EUR' }
    }
    const validUntil = addDays(parisToday(), CONSENT_DAYS)
    return Promise.resolve({
      ref: demoConsentRef(code),
      validUntil: new Date(`${validUntil}T12:00:00Z`),
      accounts: [account('checking'), account('savings')],
    })
  }

  async readOperations(
    account: string,
    days: DayRange,
  ): Promise<OperationsRead> {
    if (!/^(checking|savings):/.test(account)) {
      throw new BankConnectorError('consent_ended')
    }
    const held = await this.history(account, days)
    const operations = held.filter(({ bookingDate }, at) => {
      const firstOfDay = held[at - 1]?.bookingDate !== bookingDate
      return !(firstOfDay && dayNumber(bookingDate) % MISSING_EVERY_DAYS === 0)
    })
    const lastHeld = held.at(-1)?.bookingDate ?? ''
    if (account.startsWith('checking:')) {
      for (let day = days.from; day <= days.to; day = addDays(day, 1)) {
        const made = DAILY[dayNumber(day) % DAILY.length]
        const known = day <= lastHeld && dayNumber(day) % EXTRA_EVERY_DAYS !== 0
        if (made && !known) operations.push(cardPayment(day, made))
      }
      if (lastHeld) operations.push(...toAsk(lastHeld, days.to))
    }
    // Today's payment is not confirmed yet: the screens show it waiting.
    const waiting =
      account.startsWith('checking:') && days.to >= parisToday()
        ? { status: 1 }
        : {}
    return { operations, pending: 0, unreadable: waiting }
  }

  endConsent(): Promise<void> {
    return Promise.resolve()
  }
}

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS

const toAsk = (lastHeld: string, to: string): BankOperation[] =>
  TO_ASK.map(([after, amountCents, label]) =>
    operation(addDays(lastHeld, after), amountCents, label),
  ).filter(({ bookingDate }) => bookingDate <= to)

function cardPayment(
  day: string,
  [amountCents, merchant]: [number, string],
): BankOperation {
  const [, month, date] = day.split('-')
  return operation(day, amountCents, `PAIEMENT CB ${date}${month} ${merchant}`)
}

const operation = (
  day: string,
  amountCents: number,
  label: string,
): BankOperation => ({
  bookingDate: day,
  valueDate: day,
  amountCents,
  balanceAfterCents: null,
  label,
})
