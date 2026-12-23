import type { ConnectedAccountKind } from '#/database/schema/domain-enums'

/**
 * The port every bank connection provider implements (ADR 0014, #1310): one
 * adapter per provider, and nothing outside it knows which one is used. A
 * provider only ever reads. The user signs in at their bank, on the bank's
 * page: Capi never sees a bank password.
 */
export interface BankConnector {
  /** The provider's id, stored with what it connects (`enable_banking`). */
  readonly provider: string
  /** The banks it reaches in a country (ISO 3166, `FR`). */
  listBanks(country: string): Promise<ConnectableBank[]>
  /** Where to send the user to give their consent, at their bank. */
  startConsent(ask: ConsentAsk): Promise<{ url: string }>
  /** The consent given, from the `code` the bank's page came back with. */
  finishConsent(code: string): Promise<BankConsent>
  /** The booked operations of an account over whole days, both included. */
  readOperations(account: string, days: DayRange): Promise<OperationsRead>
  /** Ends the consent at the provider: nothing can be read after. */
  endConsent(consent: string): Promise<void>
}

export interface ConnectableBank {
  name: string
  country: string
  /** The longest consent the bank gives, in days; null when not said. */
  maxConsentDays: number | null
}

export interface ConsentAsk {
  bank: Pick<ConnectableBank, 'name' | 'country'>
  validUntil: Date
  /** Where the bank's page sends the user back, with `code` and `state`. */
  redirectUrl: string
  /** Random, checked on the way back: the answer is the one asked for. */
  state: string
}

export interface BankConsent {
  /** The provider's own reference: a secret, never logged. */
  ref: string
  validUntil: Date
  accounts: ConnectedAccount[]
}

export interface ConnectedAccount {
  /** The provider's own reference, only good under this consent. */
  ref: string
  /**
   * The same for one bank account from one consent to the next, so a renewed
   * consent finds what each account feeds; null when the provider has none.
   * A secret like `ref`, and not comparable between providers.
   */
  stableRef: string | null
  kind: ConnectedAccountKind
  currency: string
}

/** Calendar days, `YYYY-MM-DD`. */
export interface DayRange {
  from: string
  to: string
}

/** A booked operation, the same whoever provides it. */
export interface BankOperation {
  /** The day the bank's own export gives it, whatever the provider calls it. */
  bookingDate: string
  valueDate: string | null
  /** Signed integer cents: money out is negative. */
  amountCents: number
  /** The account's balance after it, in cents, when the bank gives it. */
  balanceAfterCents: number | null
  /** The bank's label, on one line. */
  label: string
}

export interface OperationsRead {
  /** In the provider's order. */
  operations: BankOperation[]
  /** Not booked yet: left out, they still change or vanish. */
  pending: number
  /** Left out for want of a sure reading: counted by what was wrong. */
  unreadable: Partial<Record<UnreadableReason, number>>
}

/** What of an operation could not be read without guessing. */
export type UnreadableReason = 'status' | 'date' | 'amount' | 'label'

/**
 * Why a provider did not answer:
 * - `consent_ended`: the user must give their consent again;
 * - `rate_limited`: read too often, try again later;
 * - `unavailable`: the provider or the bank is down;
 * - `refused`: the request or the provider's key is wrong.
 */
export type BankConnectorFailure =
  | 'consent_ended'
  | 'rate_limited'
  | 'unavailable'
  | 'refused'

/** Safe to log: a reason and the provider's error code, never its message. */
export class BankConnectorError extends Error {
  constructor(
    readonly reason: BankConnectorFailure,
    readonly providerCode: string | null = null,
  ) {
    super(
      `Bank connection: ${reason}${providerCode ? ` (${providerCode})` : ''}`,
    )
    this.name = 'BankConnectorError'
  }
}
