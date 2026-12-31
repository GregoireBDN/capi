import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BankConnection } from './bank-connection'
import { createDayRead } from './day-read'
import type { Connected, DayReadApi } from './day-read'

const MORNING = Date.parse('2026-12-31T07:00:00Z')
const DAY = 86_400_000

const bank = (lastReadOn: string | null): BankConnection => ({
  id: 'cic',
  bankName: 'CIC',
  state: 'active',
  validUntil: '2027-05-01T10:00:00Z',
  accounts: [
    {
      id: 'c',
      kind: 'checking',
      currency: 'EUR',
      accountId: 'courant',
      lastReadOn,
    },
  ],
})
const WALLET = {
  id: 'ledger',
  name: 'Ledger',
  cryptoSource: 'wallet',
  cryptoSyncedAt: null,
}
const COURANT = { id: 'courant', name: 'Mon courant' }
const ALL = { banks: true, wallets: true }
const NONE = { banks: false, wallets: false }
const MOVED = [{ name: 'Ledger', valueCents: 200, deltaCents: 100 }]

let kept: number
let held: Connected<BankConnection>
let api: { [K in keyof DayReadApi<BankConnection>]: ReturnType<typeof vi.fn> }
const start = () => createDayRead(api as unknown as DayReadApi<BankConnection>)

beforeEach(() => {
  kept = 0
  held = { banks: [bank('2026-12-29')], imports: [], accounts: [COURANT] }
  api = {
    connected: vi.fn(async () => held),
    readBanks: vi.fn(async (_banks: unknown, one: () => void) => {
      one()
      return { reads: [], upToDate: ['courant'], problem: null }
    }),
    readWallets: vi.fn(async () => MOVED),
    lastAt: vi.fn(() => kept),
    keepAt: vi.fn((at: number) => (kept = at)),
    changed: vi.fn(async () => undefined),
  }
})

describe('the read of the day', () => {
  it('reads what is due once, at the first opening', async () => {
    held.accounts = [COURANT, WALLET]
    const day = start()
    await day.open(ALL, MORNING)
    expect(api.readBanks).toHaveBeenCalledOnce()
    expect(day.get()).toMatchObject({
      reading: false,
      done: 2,
      total: 2,
      justRead: true,
      after: { unchanged: ['Mon courant'], placements: MOVED },
    })
    await day.open(ALL, MORNING + 1)
    expect(api.readBanks).toHaveBeenCalledOnce()
    // Looked at again: « À jour » has been said.
    expect(day.get().justRead).toBe(false)
    await day.open(ALL, MORNING + DAY)
    expect(api.readBanks).toHaveBeenCalledTimes(2)
  })

  it('reads nothing with nothing connected', async () => {
    const day = start()
    await day.open(NONE, MORNING)
    expect(api.connected).not.toHaveBeenCalled()
    expect(kept).toBe(0)
  })

  it('asks no bank for what another device read this morning', async () => {
    held.banks = [bank('2026-12-30')]
    await start().open(ALL, MORNING)
    expect(api.readBanks).toHaveBeenCalledWith([], expect.any(Function))
    expect(api.readWallets).not.toHaveBeenCalled()
  })

  it('leaves the wallets alone while Crypto is switched off', async () => {
    held.accounts = [COURANT, WALLET]
    await start().open({ banks: true, wallets: false }, MORNING)
    expect(api.readWallets).not.toHaveBeenCalled()
  })

  it('runs once when opened twice at a time', async () => {
    const day = start()
    await Promise.all([day.open(ALL, MORNING), day.open(ALL, MORNING)])
    expect(api.readBanks).toHaveBeenCalledOnce()
  })

  it('does not try again by itself after a failure, but does when asked', async () => {
    api.readBanks.mockResolvedValue({
      reads: [],
      upToDate: [],
      problem: 'La banque ne répond pas',
    })
    const day = start()
    await day.open(ALL, MORNING)
    expect(day.get()).toMatchObject({ reading: false, justRead: false })
    await day.open(ALL, MORNING + 1)
    expect(api.readBanks).toHaveBeenCalledOnce()
    await expect(day.again(ALL, MORNING + 2)).resolves.toBe(
      'La banque ne répond pas',
    )
  })

  it('ends when Capi itself does not answer', async () => {
    api.connected.mockRejectedValue(new Error('offline'))
    const day = start()
    await day.open(ALL, MORNING)
    expect(day.get()).toMatchObject({ reading: false, justRead: false })
    await expect(day.again(ALL, MORNING)).rejects.toThrow('offline')
  })

  it('a chain that fails does not fail the banks', async () => {
    held.accounts = [COURANT, WALLET]
    api.readWallets.mockRejectedValue(new Error('chain'))
    const day = start()
    await day.open(ALL, MORNING)
    expect(day.get()).toMatchObject({
      justRead: true,
      after: { placements: [] },
    })
  })

  it('gives the summary’s steps once', async () => {
    const day = start()
    await day.open(ALL, MORNING)
    expect(day.takeAfter().unchanged).toEqual(['Mon courant'])
    expect(day.takeAfter().unchanged).toEqual([])
  })
})
