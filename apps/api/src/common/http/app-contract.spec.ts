import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Fastify from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  APP_UPDATE_REQUIRED,
  MIN_APP_CONTRACT,
  readAppContract,
  registerAppContractCheck,
} from './app-contract'

describe('readAppContract (X-Capi-App-Contract, #1500)', () => {
  it('reads a whole number', () => {
    expect(readAppContract({ 'x-capi-app-contract': '3' })).toBe(3)
    expect(readAppContract({ 'x-capi-app-contract': ' 12 ' })).toBe(12)
    expect(readAppContract({ 'x-capi-app-contract': ['2', '9'] })).toBe(2)
  })

  it('counts anything else as no app at all', () => {
    expect(readAppContract({})).toBeNull()
    expect(readAppContract(undefined)).toBeNull()
    for (const value of ['', 'abc', '1.5', '-1', '1e3', '1234567'])
      expect(readAppContract({ 'x-capi-app-contract': value })).toBeNull()
  })
})

describe('registerAppContractCheck', () => {
  const app = Fastify()
  let handled = 0

  beforeAll(async () => {
    registerAppContractCheck(app, 3)
    app.post('/api/transactions', () => {
      handled += 1
      return { ok: true }
    })
    await app.ready()
  })

  afterAll(() => app.close())

  const post = (contract?: string) =>
    app.inject({
      method: 'POST',
      url: '/api/transactions?x=1',
      headers: contract ? { 'x-capi-app-contract': contract } : {},
      payload: {},
    })

  it('refuses an app older than the minimum before the route runs', async () => {
    const response = await post('2')
    expect(response.statusCode).toBe(426)
    expect(response.json()).toMatchObject({
      statusCode: 426,
      error: 'Upgrade Required',
      message: [APP_UPDATE_REQUIRED],
      path: '/api/transactions',
    })
    expect(handled).toBe(0)
  })

  it('serves the minimum, a newer app, and a client that names none', async () => {
    for (const contract of ['3', '4', undefined, 'abc'])
      expect((await post(contract)).statusCode).toBe(200)
    expect(handled).toBe(4)
  })
})

describe('MIN_APP_CONTRACT', () => {
  it('never passes what the app in this repository sends', () => {
    const source = readFileSync(
      join(__dirname, '../../../../mobile/src/lib/contract.ts'),
      'utf8',
    )
    const sent = /export const APP_CONTRACT = ([0-9]+)\n/.exec(source)?.[1]
    expect(sent).toBeDefined()
    expect(MIN_APP_CONTRACT).toBeGreaterThanOrEqual(1)
    expect(MIN_APP_CONTRACT).toBeLessThanOrEqual(Number(sent))
  })
})
