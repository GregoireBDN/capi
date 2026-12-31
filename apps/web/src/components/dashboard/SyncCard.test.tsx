import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, BankConnectionDto } from '#/api'
import { SyncCard } from './SyncCard'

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
const readStatements = vi.hoisted(() => vi.fn())
const cryptoOn = vi.hoisted(() => ({ value: true }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('#/components/import', async () => {
  const { queryOptions } = await import('@tanstack/react-query')
  const { importsControllerList } = await import('#/api')
  return {
    useOpenSync: () => openSync,
    useReadStatements: () => readStatements,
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

/** A bank's statement read and not confirmed yet. */
const waiting = (id: string, operations: number) => ({
  id,
  accountId: 'capi-CIC',
  source: 'bank_connection',
  status: 'pending',
  createdAt: new Date().toISOString(),
  counts: { new: operations },
})
/** What the read of a bank leaves to confirm, seen by the page after it. */
const brings = (...imports: ReturnType<typeof waiting>[]) =>
  api.bankSyncControllerSync.mockImplementation(async () => {
    api.importsControllerList.mockResolvedValue(ok(imports))
    return toConfirm(imports[0].id)
  })
const KEY = 'capi.sync-all.at'
const news = () =>
  screen.findByRole('button', { name: '12 nouvelles opérations' })
const loaded = () =>
  waitFor(() => {
    expect(api.bankConnectionsControllerList).toHaveBeenCalled()
    expect(api.accountsControllerList).toHaveBeenCalled()
    expect(api.importsControllerList).toHaveBeenCalled()
  })

describe('SyncCard', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.localStorage.clear()
    cryptoOn.value = true
    api.importsControllerList.mockResolvedValue(ok([]))
    api.cryptoControllerPortfolio.mockResolvedValue(portfolio(100_000))
    api.cryptoControllerRefreshPortfolio.mockResolvedValue(portfolio(112_000))
    readStatements.mockImplementation(async (ids: string[]) =>
      ids.map((id) => ({ id })),
    )
  })

  it('is not there with nothing connected', async () => {
    show([])
    await loaded()
    expect(screen.queryByRole('button')).toBeNull()
    expect(window.localStorage.getItem(KEY)).toBeNull()
  })

  it('reads by itself at the first opening of the day, then counts the news', async () => {
    brings(waiting('import-1', 12))
    show([bank('CIC')], [WALLET, COURANT])
    await userEvent.click(await news())
    expect(api.bankSyncControllerSync).toHaveBeenCalledOnce()
    expect(readStatements).toHaveBeenCalledWith(['import-1'])
    await waitFor(() =>
      expect(openSync).toHaveBeenCalledWith([{ id: 'import-1' }], {
        unchanged: [],
        placements: [
          { name: 'Ledger', valueCents: 112_000, deltaCents: 12_000 },
        ],
      }),
    )
  })

  it('says « À jour » when nothing is new, and opens how the wallets moved', async () => {
    api.bankSyncControllerSync.mockResolvedValue(UP_TO_DATE)
    show([], [WALLET])
    await userEvent.click(await screen.findByRole('button', { name: 'À jour' }))
    await waitFor(() =>
      expect(openSync).toHaveBeenCalledWith([], {
        unchanged: [],
        placements: [expect.objectContaining({ name: 'Ledger' })],
      }),
    )
  })

  it('reads nothing at a second opening the same day', async () => {
    window.localStorage.setItem(KEY, String(Date.now()))
    api.importsControllerList.mockResolvedValue(ok([waiting('import-1', 12)]))
    show([bank('CIC')])
    expect(await news()).toBeEnabled()
    expect(api.bankSyncControllerSync).not.toHaveBeenCalled()
  })

  it('offers to read again, without a word, a bank that did not answer', async () => {
    api.bankSyncControllerSync.mockResolvedValue(fail(503))
    show([bank('CIC')])
    const again = await screen.findByRole('button', {
      name: 'Relire la banque',
    })
    expect(toast.error).not.toHaveBeenCalled()
    await userEvent.click(again)
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
    expect(api.bankSyncControllerSync).toHaveBeenCalledTimes(2)
  })

  it('keeps what a bank gave when another does not answer', async () => {
    api.bankSyncControllerSync
      .mockResolvedValueOnce(fail(503))
      .mockImplementationOnce(async () => {
        api.importsControllerList.mockResolvedValue(
          ok([waiting('import-2', 12)]),
        )
        return toConfirm('import-2')
      })
    show([bank('CIC'), bank('Autre')])
    expect(await news()).toBeVisible()
  })

  it('leaves the wallets alone when Crypto is switched off', async () => {
    cryptoOn.value = false
    show([], [WALLET])
    await loaded()
    expect(api.cryptoControllerRefreshPortfolio).not.toHaveBeenCalled()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
