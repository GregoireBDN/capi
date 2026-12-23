import { describe, expect, it } from 'vitest'
import { isCalendarDate } from '#/common/calendar'
import {
  type BankConnector,
  BankConnectorError,
  type DayRange,
} from '../bank-connector'

export interface BankConnectorContract {
  /** The connector on a stand-in of its provider: synthetic data only. */
  connector: () => BankConnector
  /** A code the stand-in's bank page gives. */
  code: string
  /** Days with operations in the stand-in, and some outside them. */
  days: DayRange
  /** What the stand-in holds over those days, in cents, in any order. */
  amounts: number[]
  /** The connector when the consent is over. */
  ended: () => BankConnector
  /** Texts the stand-in holds that no error may carry. */
  secrets: string[]
}

/**
 * The contract every bank connector passes (ADR 0014): changing provider is
 * a new adapter that passes it, and nothing else.
 */
export function describeBankConnector(
  name: string,
  contract: BankConnectorContract,
): void {
  const { code, days } = contract
  const connected = async () => {
    const connector = contract.connector()
    const consent = await connector.finishConsent(code)
    return { connector, consent }
  }

  describe(`${name} (BankConnector contract)`, () => {
    it('lists French banks with a usable consent length', async () => {
      const banks = await contract.connector().listBanks('FR')
      expect(banks.length).toBeGreaterThan(0)
      for (const bank of banks) {
        expect(bank.country).toBe('FR')
        expect(bank.maxConsentDays ?? 1).toBeGreaterThan(0)
      }
    })

    it('sends the user to an https page', async () => {
      const connector = contract.connector()
      const [bank] = await connector.listBanks('FR')
      const { url } = await connector.startConsent({
        bank,
        validUntil: new Date('2027-01-31T00:00:00Z'),
        redirectUrl: 'https://localhost/capi',
        state: 'state-1',
      })
      expect(new URL(url).protocol).toBe('https:')
    })

    it('gives the consent with its end and its accounts', async () => {
      const { consent } = await connected()
      expect(consent.ref).not.toBe('')
      expect(consent.validUntil.getTime()).not.toBeNaN()
      expect(consent.accounts.length).toBeGreaterThan(0)
    })

    it('names an account the same way from one consent to the next', async () => {
      const first = await connected()
      const second = await connected()
      const stable = (c: typeof first) =>
        c.consent.accounts.map((account) => account.stableRef)
      expect(stable(second)).toEqual(stable(first))
    })

    it('reads whole signed cents, calendar dates and one-line labels', async () => {
      const { connector, consent } = await connected()
      const read = await connector.readOperations(consent.accounts[0].ref, days)
      for (const operation of read.operations) {
        expect(Number.isSafeInteger(operation.amountCents)).toBe(true)
        expect(isCalendarDate(operation.bookingDate)).toBe(true)
        expect(operation.label).toMatch(/^\S+( \S+)*$/)
      }
    })

    it('reads every operation of the days asked, and no other', async () => {
      const { connector, consent } = await connected()
      const read = await connector.readOperations(consent.accounts[0].ref, days)
      const sorted = (cents: number[]) => [...cents].sort((a, b) => a - b)
      expect(sorted(read.operations.map((o) => o.amountCents))).toEqual(
        sorted(contract.amounts),
      )
      for (const { bookingDate } of read.operations) {
        expect(bookingDate >= days.from && bookingDate <= days.to).toBe(true)
      }
    })

    it('says a consent is over, without quoting the bank', async () => {
      const error: unknown = await contract
        .ended()
        .readOperations('account', days)
        .catch((e: unknown) => e)
      expect(error).toBeInstanceOf(BankConnectorError)
      expect((error as BankConnectorError).reason).toBe('consent_ended')
      for (const secret of contract.secrets) {
        expect(String(error)).not.toContain(secret)
      }
    })

    it('ends a consent', async () => {
      const { connector, consent } = await connected()
      await expect(connector.endConsent(consent.ref)).resolves.toBeUndefined()
    })
  })
}
