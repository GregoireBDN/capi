/**
 * Source of securities' closing prices in euros (ADR 0016), behind an
 * interface so it can be swapped. Privacy: an implementation only ever
 * receives an ISIN, never a quantity, an amount or a user.
 */
export interface ClosingPrice {
  /** The trading day it closed (`YYYY-MM-DD`). */
  day: string
  /** Exact decimal string. */
  priceEur: string
}

/** What a security paid for each share held the day before `exDay` (#1658). */
export interface AnnouncedDividend {
  exDay: string
  /** The ex-dividend day when the source does not say. */
  paidOn: string
  /** Before tax, exact decimal string, in `currency`. */
  amountPerShare: string
  /** ISO 4217 code. */
  currency: string
}

export interface SecurityPriceProvider {
  /** Calls the source allows in one day (UTC), every security together. */
  readonly dailyCalls: number
  /**
   * The latest closing price of an ISIN, one call. Null when the source does
   * not know it, or quotes it in another currency than the euro only.
   */
  latestClose(isin: string): Promise<ClosingPrice | null>
  /** How many calls `dividends` takes for this ISIN now. */
  dividendCalls(isin: string): number
  /**
   * The dividends of an ISIN since a day, one a day at most, in any order.
   * None when the source does not know it.
   */
  dividends(isin: string, since: string): Promise<AnnouncedDividend[]>
}

export type SecurityPriceFailure =
  | 'timeout'
  | 'network'
  | 'limit_reached'
  | 'key_refused'
  | 'http'
  | 'malformed'

/** Carries a closed reason only: never the request or the key. */
export class SecurityPriceError extends Error {
  constructor(readonly reason: SecurityPriceFailure) {
    super(`Security price failure: ${reason}`)
    this.name = 'SecurityPriceError'
  }
}

/** Nest token of the `SecurityPriceSource`, null when none is set up. */
export const SECURITY_PRICE_SOURCE = Symbol('SECURITY_PRICE_SOURCE')

export interface SecurityPriceSource {
  provider: SecurityPriceProvider
  /** Email of the one account served (ADR 0016: a personal-use plan). */
  onlyFor: string
}
