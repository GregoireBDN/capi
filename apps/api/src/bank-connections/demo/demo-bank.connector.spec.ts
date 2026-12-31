import { describe, expect, it } from 'vitest'
import { addDays, parisToday } from '#/common/calendar'
import { describeBankConnector } from '../testing/bank-connector-contract'
import { DemoBankConnector } from './demo-bank.connector'

const connector = () => new DemoBankConnector()

describeBankConnector('Demo bank', {
  connector,
  code: 'CIC',
  days: { from: '2026-12-01', to: '2026-12-07' },
  amounts: [-1240, -4385, -2190, -890, -6720, -3150],
  ended: connector,
  secrets: [],
})

describe('DemoBankConnector', () => {
  it('sends the user straight back with the state asked for', async () => {
    const { url } = await connector().startConsent({
      bank: { name: 'CIC', country: 'FR' },
      validUntil: new Date('2027-01-31T00:00:00Z'),
      redirectUrl: 'http://localhost:3000/import/bank',
      state: 'state-1',
    })
    const back = new URL(url)
    expect(back.pathname).toBe('/import/bank')
    expect(back.searchParams.get('state')).toBe('state-1')
    expect(back.searchParams.get('code')).toBe('CIC')
  })

  it('leaves one operation unconfirmed on a read that reaches today', async () => {
    const today = parisToday()
    const read = (to: string) =>
      connector().readOperations('checking:CIC', { from: '2026-01-01', to })
    expect((await read(today)).unreadable).toEqual({ status: 1 })
    expect((await read('2026-01-07')).unreadable).toEqual({})
  })

  it('gives back the days the files hold, a few of them otherwise', async () => {
    const days = { from: '2026-10-01', to: '2026-12-20' }
    const held = Array.from({ length: 61 }, (_, i) => {
      const bookingDate = addDays(days.from, i)
      return {
        bookingDate,
        valueDate: bookingDate,
        amountCents: -(i + 1),
        balanceAfterCents: null,
        label: 'ACHAT FICTIF',
      }
    })
    const bank = new DemoBankConnector(() => Promise.resolve(held))
    const { operations } = await bank.readOperations('checking:CIC', days)
    const kept = operations.filter(({ label }) => label === 'ACHAT FICTIF')
    expect(kept.length).toBeLessThan(held.length)
    expect(kept.length).toBeGreaterThan(held.length - 4)
    // Past the files' last day: the made-up operations, as before.
    const after = operations.filter(
      ({ bookingDate }) => bookingDate > '2026-11-30',
    )
    expect(after.length).toBeGreaterThan(10)
    // A repayment and a subscription for Capi to ask about (#1833).
    const labels = after.map(({ label }) => label)
    expect(labels).toContain('VIR SEPA CAMILLE MARTIN LOYER')
    expect(labels).toContain('PRLV SEPA BASIC FIT')
  })
})
