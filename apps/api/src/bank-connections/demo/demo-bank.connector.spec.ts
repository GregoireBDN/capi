import { describe, expect, it } from 'vitest'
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
})
