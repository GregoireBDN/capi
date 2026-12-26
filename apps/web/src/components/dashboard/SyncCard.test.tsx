import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, BankConnectionDto } from '#/api'
import { SyncCard } from './SyncCard'
import { readLately, rememberRead } from './sync-all'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  bankSyncControllerSync: vi.fn(),
  cryptoControllerPortfolio: vi.fn(),
  cryptoControllerRefreshPortfolio: vi.fn(),
  importsControllerList: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const openSync = vi.hoisted(() => vi.fn())
const cryptoOn = vi.hoisted(() => ({ value: true }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('#/components/import', async () => {
  const { queryOptions } = await import('@tanstack/react-query')
  const { importsControllerList } = await import('#/api')
  return {
    useOpenSync: () => openSync,
    importsQuery: queryOptions({
      queryKey: ['imports'],
      queryFn: async () =>
        (await importsControllerList({ throwOnError: false })).data ?? [],
    }),
  }
})
vi.mock('#/lib/modules', () => ({ useModuleOn: () => cryptoOn.value }))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })
const fail = (status: number) => ({
  error: {},
  response: { ok: false, status },
})
const toConfirm = (id: string) => ok({ state: 'to_confirm', import: { id } })
const UP_TO_DATE = ok({ state: 'up_to_date', import: null })

const bank = (id: string): BankConnectionDto => ({
  id,
  provider: 'demo',
  bankName: id,
  bankCountry: 'FR',
  state: 'active',
  validUntil: '2099-01-01T10:00:00.000Z',
  accounts: [
    {
      id: `${id}-courant`,
      kind: 'checking',
      accountId: `capi-${id}`,
      currency: 'EUR',
      lastReadOn: null,
    },
  ],
})
const WALLET = {
  id: 'ledger',
  name: 'Ledger',
  type: 'crypto',
  cryptoSource: 'wallet',
  cryptoSyncedAt: null,
  archivedAt: null,
} as AccountDto
const COURANT = { id: 'capi-CIC', name: 'Mon courant' } as AccountDto
const portfolio = (valueCents: number) =>
  ok({
    accounts: [
      { accountId: 'ledger', name: 'Ledger', source: 'wallet', valueCents },
    ],
  })

function show(connections: BankConnectionDto[], accounts: AccountDto[] = []) {
  api.bankConnectionsControllerList.mockResolvedValue(
    ok({ available: true, connections }),
  )
  api.accountsControllerList.mockResolvedValue(ok(accounts))
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <SyncCard />
    </QueryClientProvider>,
  )
}

const key = () => screen.findByRole('button', { name: 'Importer' })
const loaded = () =>
  waitFor(() => {
    expect(api.bankConnectionsControllerList).toHaveBeenCalled()
    expect(api.accountsControllerList).toHaveBeenCalled()
  })

describe('SyncCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    cryptoOn.value = true
    api.importsControllerList.mockResolvedValue(ok([]))
    api.cryptoControllerPortfolio.mockResolvedValue(portfolio(100_000))
    api.cryptoControllerRefreshPortfolio.mockResolvedValue(portfolio(112_000))
  })

  it('is not there with nothing connected', async () => {
    show([])
    await loaded()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('names no bank or account', async () => {
    show([bank('CIC')])
    await key()
    expect(screen.queryByText('CIC')).toBeNull()
  })

  it('shows the day of the last import', async () => {
    api.importsControllerList.mockResolvedValue(
      ok([
        { source: 'bank_connection', createdAt: '2026-03-04T10:00:00.000Z' },
        { source: 'cic_csv', createdAt: '2026-05-01T10:00:00.000Z' },
      ]),
    )
    show([bank('CIC')])
    expect(await screen.findByText(/4 mars/)).toBeVisible()
  })

  it('reads every bank and the wallets, then opens the steps', async () => {
    api.bankSyncControllerSync
      .mockResolvedValueOnce(UP_TO_DATE)
      .mockResolvedValueOnce(toConfirm('import-2'))
    show([bank('CIC'), bank('Autre')], [WALLET, COURANT])
    await userEvent.click(await key())
    await waitFor(() =>
      expect(openSync).toHaveBeenCalledWith([{ id: 'import-2' }], {
        unchanged: ['Mon courant'],
        placements: [
          { name: 'Ledger', valueCents: 112_000, deltaCents: 12_000 },
        ],
      }),
    )
    expect(readLately()).toBe(true)
  })

  it('stays away when everything was read less than an hour ago', async () => {
    rememberRead(Date.now() - 59 * 60_000)
    show([bank('CIC')])
    await loaded()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('is back an hour after the last read', async () => {
    rememberRead(Date.now() - 61 * 60_000)
    show([bank('CIC')])
    expect(await key()).toBeVisible()
  })

  it('shows for a wallet alone, and reads no bank', async () => {
    show([], [WALLET])
    await userEvent.click(await key())
    await waitFor(() => expect(openSync).toHaveBeenCalled())
    expect(api.bankSyncControllerSync).not.toHaveBeenCalled()
  })

  it('leaves the wallets alone when Crypto is switched off', async () => {
    cryptoOn.value = false
    show([], [WALLET])
    await loaded()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('stays to be tried again, and keeps what a bank gave, when another does not answer', async () => {
    api.bankSyncControllerSync
      .mockResolvedValueOnce(fail(503))
      .mockResolvedValueOnce(toConfirm('import-2'))
    show([bank('CIC'), bank('Autre')])
    await userEvent.click(await key())
    await waitFor(() =>
      expect(openSync).toHaveBeenCalledWith([{ id: 'import-2' }], {
        unchanged: [],
        placements: [],
      }),
    )
    expect(toast.error).toHaveBeenCalledWith(
      'La banque ne répond pas. Réessayez plus tard.',
    )
    expect(readLately()).toBe(false)
  })

  it('a chain that fails does not fail the banks', async () => {
    api.cryptoControllerRefreshPortfolio.mockResolvedValue(fail(503))
    api.bankSyncControllerSync.mockResolvedValue(UP_TO_DATE)
    show([bank('CIC')], [WALLET, COURANT])
    await userEvent.click(await key())
    await waitFor(() =>
      expect(openSync).toHaveBeenCalledWith([], {
        unchanged: ['Mon courant'],
        placements: [],
      }),
    )
  })
})
