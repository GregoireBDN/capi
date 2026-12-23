import { DAY_MS, SECOND_MS } from '#/common/durations'
import {
  type BankConnector,
  BankConnectorError,
  type BankConsent,
  type ConnectableBank,
  type ConnectedAccount,
  type ConsentAsk,
  type DayRange,
  type OperationsRead,
} from '../bank-connector'
import {
  type EnableBankingApp,
  EnableBankingClient,
} from './enable-banking.client'
import {
  authAnswer,
  banksAnswer,
  sessionAnswer,
  transactionsAnswer,
} from './enable-banking.schemas'
import { readTransaction } from './read-transaction'

/** Far more than years of operations: stops a pagination that never ends. */
const MAX_PAGES = 500

/** ISO 20022 cash account types, as Enable Banking gives them. */
const ACCOUNT_KINDS: Record<string, ConnectedAccount['kind']> = {
  CACC: 'checking',
  SVGS: 'savings',
  CARD: 'card',
}

/**
 * Enable Banking (Finland, a licensed account information provider). Free
 * for one's own accounts, each linked first in its control panel; serving
 * other people needs a contract (ADR 0014).
 */
export class EnableBankingConnector implements BankConnector {
  readonly provider = 'enable_banking'
  private readonly client: EnableBankingClient

  constructor(app: EnableBankingApp, fetchFn: typeof fetch = fetch) {
    this.client = new EnableBankingClient(app, fetchFn)
  }

  async listBanks(country: string): Promise<ConnectableBank[]> {
    const path = `/aspsps?${new URLSearchParams({ country }).toString()}`
    const { aspsps } = await this.client.call(
      { method: 'GET', path },
      banksAnswer,
    )
    return aspsps.map((bank) => ({
      name: bank.name,
      country: bank.country,
      maxConsentDays: bank.maximum_consent_validity
        ? Math.floor((bank.maximum_consent_validity * SECOND_MS) / DAY_MS)
        : null,
    }))
  }

  startConsent(ask: ConsentAsk): Promise<{ url: string }> {
    const body = {
      access: { valid_until: ask.validUntil.toISOString() },
      aspsp: { name: ask.bank.name, country: ask.bank.country },
      state: ask.state,
      redirect_url: ask.redirectUrl,
      psu_type: 'personal',
    }
    return this.client.call({ method: 'POST', path: '/auth', body }, authAnswer)
  }

  async finishConsent(code: string): Promise<BankConsent> {
    const session = await this.client.call(
      { method: 'POST', path: '/sessions', body: { code } },
      sessionAnswer,
    )
    return {
      ref: session.session_id,
      validUntil: new Date(session.access.valid_until),
      accounts: session.accounts.flatMap((account) =>
        account.uid
          ? [
              {
                ref: account.uid,
                stableRef: account.identification_hash ?? null,
                kind: ACCOUNT_KINDS[account.cash_account_type] ?? 'other',
                currency: account.currency,
              },
            ]
          : [],
      ),
    }
  }

  async readOperations(
    account: string,
    days: DayRange,
  ): Promise<OperationsRead> {
    const read: OperationsRead = { operations: [], pending: 0, unreadable: {} }
    // No `date_to`: the last days' operations may be booked after them.
    const query = new URLSearchParams({ date_from: days.from })
    const path = `/accounts/${encodeURIComponent(account)}/transactions`
    for (let page = 0; page < MAX_PAGES; page++) {
      const answer = await this.client.call(
        { method: 'GET', path: `${path}?${query.toString()}` },
        transactionsAnswer,
      )
      for (const transaction of answer.transactions) {
        const reading = readTransaction(transaction)
        if ('pending' in reading) read.pending++
        else if ('unreadable' in reading) {
          const reason = reading.unreadable
          read.unreadable[reason] = (read.unreadable[reason] ?? 0) + 1
        }
        // The answer goes past the days asked, at both ends for some banks.
        else if (within(reading.operation.bookingDate, days)) {
          read.operations.push(reading.operation)
        }
      }
      // A page may be empty and still have a next one.
      if (!answer.continuation_key) return read
      query.set('continuation_key', answer.continuation_key)
    }
    // Half a history would look complete: nothing instead.
    throw new BankConnectorError('unavailable', 'TOO_MANY_PAGES')
  }

  async endConsent(consent: string): Promise<void> {
    const path = `/sessions/${encodeURIComponent(consent)}`
    await this.client.send({ method: 'DELETE', path })
  }
}

function within(day: string, { from, to }: DayRange): boolean {
  return day >= from && day <= to
}
