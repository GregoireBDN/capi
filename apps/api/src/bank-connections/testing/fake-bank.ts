import type { DatabaseService } from '#/database/database.service'
import type {
  BankConnector,
  BankOperation,
  ConnectedAccount,
  DayRange,
  OperationsRead,
} from '../bank-connector'
import { BankConsents } from '../bank-consents'
import { BankProviders } from '../bank-providers'

/** A provider in memory for specs: synthetic data only. */
export class FakeBank implements BankConnector {
  /** The last consent asked for. */
  asked: { state: string; redirectUrl: string; validUntil: Date } | null = null
  /** What the bank opens at the next consent. */
  accounts: ConnectedAccount[] = [connectedAccount()]
  /** What the bank account holds, whatever the days. */
  operations: BankOperation[] = []
  unreadable: OperationsRead['unreadable'] = {}
  /** The days last asked for. */
  read: DayRange | null = null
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

  readOperations(_account: string, days: DayRange): Promise<OperationsRead> {
    this.read = days
    return this.answer({
      operations: this.operations.filter(
        ({ bookingDate }) => bookingDate >= days.from && bookingDate <= days.to,
      ),
      pending: 0,
      unreadable: this.unreadable,
    })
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
