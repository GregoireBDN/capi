import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, BankConnectionDto, ImportDetailDto } from '#/api'
import { AppReturn, BankReturn } from './BankReturn'
import { BankSection } from './BankSection'
import { RenewCards } from './RenewCards'

const api = vi.hoisted(() => ({
  bankConnectionsControllerFeed: vi.fn(),
  bankConnectionsControllerFinish: vi.fn(),
  bankConnectionsControllerEnd: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  bankConnectionsControllerRenew: vi.fn(),
  bankSyncControllerSync: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })
const fail = (status: number) => ({
  error: {},
  response: { ok: false, status },
})
const CONSENT_ENDED = { state: 'consent_ended', import: null }

const accounts = [
  { id: 'capi-1', name: 'Mon courant', type: 'checking', institution: 'CIC' },
  { id: 'capi-2', name: 'Mon livret', type: 'savings', institution: 'CIC' },
] as AccountDto[]

const bankAccount = (
  id: string,
  kind: 'checking' | 'savings',
  accountId: string | null,
) => ({ id, kind, accountId, currency: 'EUR', lastReadOn: null })

const bank = (changes: Partial<BankConnectionDto> = {}): BankConnectionDto => ({
  id: 'bank-1',
  provider: 'demo',
  bankName: 'CIC',
  bankCountry: 'FR',
  state: 'active',
  validUntil: '2099-01-01T10:00:00.000Z',
  accounts: [
    bankAccount('b-1', 'checking', 'capi-1'),
    bankAccount('b-2', 'savings', 'capi-2'),
  ],
  ...changes,
})

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
  return userEvent.setup()
}

function section(connections: BankConnectionDto[], openId?: string) {
  const onReads = vi.fn()
  const user = wrap(
    <BankSection
      banks={{ available: true, connections }}
      accounts={accounts}
      openId={openId}
      onReads={onReads}
    />,
  )
  return { user, onReads }
}

const click = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole('button', { name }))

beforeEach(() => vi.clearAllMocks())

describe('BankSection', () => {
  it('reads every account in one tap, and hands over what is to confirm', async () => {
    const read = { id: 'import-1' } as ImportDetailDto
    api.bankSyncControllerSync
      .mockResolvedValueOnce(ok({ state: 'up_to_date', import: null }))
      .mockResolvedValueOnce(ok({ state: 'to_confirm', import: read }))
    const { user, onReads } = section([bank()])
    await click(user, 'Mettre à jour')
    await waitFor(() => expect(onReads).toHaveBeenCalledWith([read]))
    expect(
      api.bankSyncControllerSync.mock.calls.map(
        ([{ path }]) => path.connectedAccountId,
      ),
    ).toEqual(['b-1', 'b-2'])
  })

  it('says it when there is nothing new', async () => {
    api.bankSyncControllerSync.mockResolvedValue(
      ok({ state: 'up_to_date', import: null }),
    )
    const { user, onReads } = section([bank()])
    await click(user, 'Mettre à jour')
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Déjà à jour'),
    )
    expect(onReads).not.toHaveBeenCalled()
  })

  it('stops at a consent the bank ended', async () => {
    api.bankSyncControllerSync.mockResolvedValue(ok(CONSENT_ENDED))
    const { user } = section([bank()])
    await click(user, 'Mettre à jour')
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('CIC redemande votre accord'),
    )
    expect(api.bankSyncControllerSync).toHaveBeenCalledTimes(1)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('still hands over what an account gave when the next one fails', async () => {
    const read = { id: 'import-1' } as ImportDetailDto
    api.bankSyncControllerSync
      .mockResolvedValueOnce(ok({ state: 'to_confirm', import: read }))
      .mockResolvedValueOnce(fail(503))
    const { user, onReads } = section([bank()])
    await click(user, 'Mettre à jour')
    await waitFor(() => expect(onReads).toHaveBeenCalledWith([read]))
    expect(toast.error).toHaveBeenCalledWith(
      'La banque ne répond pas, réessayez plus tard',
    )
  })

  it('offers only « Renouveler » once the consent is over', () => {
    section([bank({ state: 'ended' })])
    expect(screen.getByText('Accord terminé')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Renouveler' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Mettre à jour' })).toBeNull()
  })

  it('gives the last week of a consent its own card, which renews it', async () => {
    const DAY = 86_400_000
    const at = (days: number) => new Date(Date.now() + days * DAY).toISOString()
    api.bankConnectionsControllerList.mockResolvedValue(
      ok({
        available: true,
        connections: [
          bank({ validUntil: at(3) }),
          bank({ id: 'bank-2', bankName: 'Autre', validUntil: at(30) }),
        ],
      }),
    )
    api.bankConnectionsControllerRenew.mockResolvedValue(fail(502))
    const user = wrap(<RenewCards />)
    const card = await screen.findByRole('region', { name: 'Accès à CIC' })
    expect(card).toHaveTextContent(/Avant le \d/)
    expect(screen.queryByRole('region', { name: 'Accès à Autre' })).toBeNull()
    await click(user, 'Renouveler l’accès à CIC')
    expect(api.bankConnectionsControllerRenew).toHaveBeenCalled()
  })

  it('shows nothing of a bank never answered', () => {
    section([bank({ state: 'pending', validUntil: null, accounts: [] })])
    expect(
      screen.getByRole('button', { name: 'Relier ma banque' }),
    ).toBeEnabled()
  })

  it('opens a new bank on the accounts it guesses, saved with the update', async () => {
    api.bankConnectionsControllerFeed.mockResolvedValue(ok(undefined))
    api.bankSyncControllerSync.mockResolvedValue(
      ok({ state: 'up_to_date', import: null }),
    )
    const fresh = bank({
      accounts: [
        bankAccount('b-2', 'savings', null),
        bankAccount('b-1', 'checking', null),
      ],
    })
    const { user } = section([fresh], 'bank-1')
    const current = screen.getByLabelText(
      'Compte courant : compte à mettre à jour',
    )
    expect(current).toHaveValue('capi-1')
    await user.selectOptions(
      screen.getByLabelText('Livret : compte à mettre à jour'),
      'Aucun',
    )
    await click(user, 'Mettre à jour')
    await waitFor(() =>
      expect(api.bankSyncControllerSync).toHaveBeenCalledTimes(1),
    )
    expect(
      api.bankConnectionsControllerFeed.mock.calls.map(([{ path, body }]) => [
        path.connectedAccountId,
        body.accountId,
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['b-1', 'capi-1'],
        ['b-2', null],
      ]),
    )
  })
})

describe('BankReturn', () => {
  const back = (query: string) => {
    window.history.replaceState(null, '', `/import/bank${query}`)
    wrap(<BankReturn />)
  }

  it('saves the consent, digits kept as they came, then opens the bank', async () => {
    api.bankConnectionsControllerFinish.mockResolvedValue(ok(bank()))
    back('?state=abc&code=00123456789012345678')
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/import',
        search: { bank: 'bank-1' },
        replace: true,
      }),
    )
    expect(api.bankConnectionsControllerFinish).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { state: 'abc', code: '00123456789012345678' },
      }),
    )
  })

  it('says it when the user refused at the bank, without asking Capi', async () => {
    back('?state=abc&error=access_denied')
    expect(await screen.findByText('Banque non reliée')).toBeInTheDocument()
    expect(api.bankConnectionsControllerFinish).not.toHaveBeenCalled()
  })

  it('says it when the request is too old', async () => {
    api.bankConnectionsControllerFinish.mockResolvedValue(fail(404))
    back('?state=abc&code=c')
    expect(await screen.findByRole('alert')).toHaveTextContent('recommencez')
  })
})

describe('AppReturn', () => {
  it('offers the way back to the phone app, and asks Capi nothing', () => {
    const url = 'capi://import/bank?state=app.abc&code=c'
    wrap(<AppReturn url={url} />)
    expect(screen.getByRole('link', { name: 'Ouvrir Capi' })).toHaveAttribute(
      'href',
      url,
    )
    expect(api.bankConnectionsControllerFinish).not.toHaveBeenCalled()
  })
})
