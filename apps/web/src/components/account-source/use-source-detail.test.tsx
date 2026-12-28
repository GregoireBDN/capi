import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, BankConnectionsDto } from '#/api'
import { AccountDetails } from '#/components/account-core'
import { useSourceDetail } from './use-source-detail'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  bankConnectionsControllerBanks: vi.fn(),
  importsControllerList: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })

const account = (changes: Partial<AccountDto> = {}) =>
  ({
    id: 'account-1',
    name: 'Mon courant',
    type: 'checking',
    institution: 'Banque Démo',
    balanceOnly: false,
    archivedAt: null,
    ...changes,
  }) as AccountDto

const banks = (
  state: 'active' | 'ended' = 'active',
  available = true,
): BankConnectionsDto => ({
  available,
  connections: [
    {
      id: 'bank-1',
      provider: 'demo',
      bankName: 'Banque Démo',
      bankCountry: 'FR',
      state,
      validUntil: '2099-01-01T10:00:00.000Z',
      accounts: [
        {
          id: 'opened-1',
          kind: 'checking',
          currency: 'EUR',
          accountId: 'account-1',
          lastReadOn: null,
        },
      ],
    },
  ],
})

function Page({ of }: { of: AccountDto }) {
  const source = useSourceDetail(of, of.archivedAt === null)
  return (
    <>
      <AccountDetails items={[source.detail]} />
      {source.panel}
    </>
  )
}

function page(of: AccountDto, connections = banks()) {
  api.bankConnectionsControllerList.mockResolvedValue(ok(connections))
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <Page of={of} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.accountsControllerList.mockResolvedValue(ok([]))
  api.importsControllerList.mockResolvedValue(ok([]))
})

describe('the row « Source » (#1524)', () => {
  it('names the bank of a connected account and opens its panel', async () => {
    page(account())
    const row = await screen.findByRole('button', { name: /Source/ })
    expect(row).toHaveTextContent('Banque Démo')
    await userEvent.click(row)
    expect(screen.getByRole('radio', { name: /Banque reliée/ })).toBeChecked()
  })

  it('says « Fichier » for an account no bank feeds', async () => {
    page(account({ id: 'account-2' }))
    expect(
      await screen.findByRole('button', { name: /Source/ }),
    ).toHaveTextContent('Fichier')
  })

  it('says « Solde seul »', async () => {
    page(account({ balanceOnly: true }))
    expect(
      await screen.findByRole('button', { name: /Source/ }),
    ).toHaveTextContent('Solde seul')
  })

  it('says « à renouveler » once the consent is over', async () => {
    page(account(), banks('ended'))
    expect(
      await screen.findByRole('button', { name: /Source/ }),
    ).toHaveTextContent('Banque Démo · à renouveler')
  })

  it('never shows « Banque reliée » to a user without a provider', async () => {
    page(account({ id: 'account-2' }), { available: false, connections: [] })
    await userEvent.click(await screen.findByRole('button', { name: /Source/ }))
    expect(screen.queryByRole('radio', { name: /Banque/ })).toBeNull()
  })

  it('has no row on an investment or an archived account', async () => {
    page(account({ type: 'brokerage' }))
    page(account({ archivedAt: '2026-01-01T00:00:00.000Z' }))
    await vi.waitFor(() =>
      expect(api.bankConnectionsControllerList).toHaveBeenCalled(),
    )
    expect(screen.queryByRole('button', { name: /Source/ })).toBeNull()
  })
})
