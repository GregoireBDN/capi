import type { DatabaseService } from '#/database/database.service'
import type { BankConnector, ConnectedAccount } from '../bank-connector'
import { BankConsents } from '../bank-consents'
import { BankProviders } from '../bank-providers'

/** A provider in memory for specs: synthetic data only. */
export class FakeBank implements BankConnector {
  /** The last consent asked for. */
  asked: { state: string; redirectUrl: string; validUntil: Date } | null = null
  /** What the bank opens at the next consent. */
  accounts: ConnectedAccount[] = [connectedAccount()]
  /** Consents ended, in order. */
  ended: string[] = []
  /** Thrown by the next calls when set. */
  failure: Error | null = null
  private given = 0

  constructor(readonly provider: string) {}

  listBanks(country: string) {
    return this.answer([
      { name: 'Banque fictive', country, maxConsentDays: 180 },
    ])
  }

  startConsent(ask: { state: string; redirectUrl: string; validUntil: Date }) {
    this.asked = ask
    return this.answer({ url: `https://${this.provider}.test/consent` })
  }

  finishConsent() {
    this.given++
    return this.answer({
      ref: `${this.provider}-consent-${this.given}`,
      validUntil: this.asked!.validUntil,
      accounts: this.accounts,
    })
  }

  readOperations() {
    return this.answer({ operations: [], pending: 0, unreadable: {} })
  }

  async endConsent(consent: string) {
    await this.answer(null)
    this.ended.push(consent)
  }

  private answer<T>(value: T): Promise<T> {
    return this.failure ? Promise.reject(this.failure) : Promise.resolve(value)
  }
}

export function connectedAccount(
  changes: Partial<ConnectedAccount> = {},
): ConnectedAccount {
  return {
    ref: 'ref-1',
    stableRef: 'stable-1',
    kind: 'checking',
    currency: 'EUR',
    ...changes,
  }
}

/** The providers and their calls over `banks`, on `database`. */
export function fakeConsents(
  database: DatabaseService,
  banks: BankConnector[],
  onlyFor: string | null = null,
) {
  const providers = new BankProviders(
    banks.map((connector) => ({ connector, onlyFor })),
    database,
  )
  return { providers, consents: new BankConsents(providers, database) }
}
