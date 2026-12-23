import { verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { BankConnectorError } from '../bank-connector'
import { describeBankConnector } from '../testing/bank-connector-contract'
import {
  enableBankingAnswer,
  type FakeAnswer,
  fakeFetch,
  TEST_APP,
  transaction,
} from '../testing/enable-banking-fake'
import { EnableBankingConnector } from './enable-banking.connector'

const DAYS = { from: '2026-11-01', to: '2026-12-31' }
const connectorOn = (answer: Parameters<typeof fakeFetch>[0]) => {
  const { fetchFn, calls } = fakeFetch(answer)
  return { connector: new EnableBankingConnector(TEST_APP, fetchFn), calls }
}
const failing = (answer: FakeAnswer) =>
  connectorOn(() => answer)
    .connector.readOperations('account-1', DAYS)
    .catch((e: unknown) => e as BankConnectorError)

describeBankConnector('Enable Banking', {
  connector: () => connectorOn(enableBankingAnswer).connector,
  code: 'code-1',
  days: DAYS,
  amounts: [-1250, -1250, 200_000],
  ended: () =>
    connectorOn(() => ({
      status: 401,
      body: { error: 'EXPIRED_SESSION', message: 'M. FICTIF' },
    })).connector,
  secrets: ['M. FICTIF', TEST_APP.privateKey],
})

describe('EnableBankingConnector', () => {
  it('signs each call for its application', async () => {
    const { connector, calls } = connectorOn(enableBankingAnswer)
    await connector.listBanks('FR')
    const [header, claims, signature] = calls[0].authorization
      .replace('Bearer ', '')
      .split('.')
    const decode = (part: string): unknown =>
      JSON.parse(Buffer.from(part, 'base64url').toString())
    expect(decode(header)).toEqual({ typ: 'JWT', alg: 'RS256', kid: 'app-1' })
    expect(decode(claims)).toMatchObject({
      iss: 'enablebanking.com',
      aud: 'api.enablebanking.com',
    })
    expect(
      verify(
        'RSA-SHA256',
        Buffer.from(`${header}.${claims}`),
        TEST_APP.publicKey,
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true)
  })

  it('asks for the days, then for the next page of the same days', async () => {
    const { connector, calls } = connectorOn(enableBankingAnswer)
    const read = await connector.readOperations('account-1', DAYS)
    expect(
      calls.map(({ url }) => Object.fromEntries(url.searchParams)),
    ).toEqual([
      { date_from: DAYS.from },
      {
        date_from: DAYS.from,
        continuation_key: 'page-2',
      },
    ])
    expect(read.pending).toBe(1)
    expect(read.unreadable).toEqual({ amount: 1 })
  })

  it('gives nothing rather than half a history when pages never end', async () => {
    const error = await failing({
      body: { transactions: [transaction()], continuation_key: 'again' },
    })
    expect(error).toMatchObject({ providerCode: 'TOO_MANY_PAGES' })
  })

  it('says a bank’s consent length in days, and leaves closed accounts out', async () => {
    const { connector } = connectorOn(enableBankingAnswer)
    expect(await connector.listBanks('FR')).toEqual([
      { name: 'CIC', country: 'FR', maxConsentDays: 180 },
    ])
    const { accounts } = await connector.finishConsent('code-1')
    expect(accounts).toEqual([
      {
        ref: 'account-1',
        stableRef: 'hash-1',
        kind: 'checking',
        currency: 'EUR',
      },
    ])
  })

  it.each([
    [400, { error: 'ASPSP_ERROR' }, 'unavailable'],
    [429, { error: 'ASPSP_RATE_LIMIT_EXCEEDED' }, 'rate_limited'],
    [429, {}, 'rate_limited'],
    [503, 'down', 'unavailable'],
    [403, { error: 'not a code: M. FICTIF' }, 'refused'],
  ])('reads a %i as a reason', async (status, body, reason) => {
    const error = await failing({ status, body })
    expect(error).toMatchObject({ reason })
    expect(String(error)).not.toContain('FICTIF')
  })

  it('gives the status of a refusal that names no code', async () => {
    const error = await failing({ status: 401, body: { message: 'FICTIF' } })
    expect(String(error)).toBe(
      'BankConnectorError: Bank connection: refused (HTTP_401)',
    )
  })

  it('names the field of an answer it does not know, never its value', async () => {
    const error = await failing({
      body: { transactions: [transaction({ booking_date: 42 })] },
    })
    expect(String(error)).toContain('transactions.0.booking_date')
    expect(String(error)).not.toContain('42')
  })

  it('refuses a key that is not an RSA private key, without quoting it', () => {
    expect(
      () => new EnableBankingConnector({ ...TEST_APP, privateKey: 'secret' }),
    ).toThrow(new BankConnectorError('refused', 'INVALID_KEY'))
  })

  it('says unavailable when the network fails', async () => {
    const down = () => Promise.reject(new Error('getaddrinfo'))
    await expect(
      new EnableBankingConnector(TEST_APP, down).listBanks('FR'),
    ).rejects.toMatchObject({ reason: 'unavailable' })
  })
})
