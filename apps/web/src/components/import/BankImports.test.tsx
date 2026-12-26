import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BankConnectionDto } from '#/api'
import { BankImports } from './BankImports'
import { resetImportRun, useImportRun } from './import-run'

const api = vi.hoisted(() => ({
  bankConnectionsControllerList: vi.fn(),
  bankConnectionsControllerFeed: vi.fn(),
  bankSyncControllerSync: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })
const fail = (status: number) => ({
  error: {},
  response: { ok: false, status },
})
const toConfirm = (id: string) =>
  ok({ state: 'to_confirm', import: { id, fileName: 'CIC' } })

const fed = (id: string, kind: 'checking' | 'savings') => ({
  id,
  kind,
  accountId: `capi-${id}`,
  currency: 'EUR',
  lastReadOn: '2026-12-16',
})

const bank = (changes: Partial<BankConnectionDto> = {}): BankConnectionDto => ({
  id: 'bank-1',
  provider: 'demo',
  bankName: 'CIC',
  bankCountry: 'FR',
  state: 'active',
  validUntil: '2099-01-01T10:00:00.000Z',
  accounts: [fed('b-1', 'checking'), fed('b-2', 'savings')],
  ...changes,
})

/** How many statements wait after the one opened. */
function Waiting() {
  return <output>{useImportRun().reads.length}</output>
}

function show(connections: BankConnectionDto[]) {
  api.bankConnectionsControllerList.mockResolvedValue(
    ok({ available: true, connections }),
  )
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <BankImports />
      <Waiting />
    </QueryClientProvider>,
  )
}

const key = () => screen.findByRole('button', { name: 'Importer' })

describe('BankImports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetImportRun()
  })

  it('shows no card for a bank that cannot be read', async () => {
    show([
      bank({ id: 'over', state: 'ended' }),
      bank({
        id: 'unfed',
        accounts: [{ ...fed('b-1', 'checking'), accountId: null }],
      }),
    ])
    await waitFor(() =>
      expect(api.bankConnectionsControllerList).toHaveBeenCalled(),
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('opens the first statement to confirm, the other account after it', async () => {
    api.bankSyncControllerSync
      .mockResolvedValueOnce(toConfirm('import-1'))
      .mockResolvedValueOnce(toConfirm('import-2'))
    show([bank()])
    await userEvent.click(await key())
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        expect.objectContaining({ params: { importId: 'import-1' } }),
      ),
    )
    expect(screen.getByRole('status')).toHaveTextContent('1')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('says « Déjà à jour » and stays when nothing is new', async () => {
    api.bankSyncControllerSync.mockResolvedValue(
      ok({ state: 'up_to_date', import: null }),
    )
    show([bank()])
    await userEvent.click(await key())
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Déjà à jour'),
    )
    expect(navigate).not.toHaveBeenCalled()
  })

  it('stays and says it when the bank does not answer', async () => {
    api.bankSyncControllerSync.mockResolvedValue(fail(503))
    show([bank()])
    await userEvent.click(await key())
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'La banque ne répond pas. Réessayez plus tard.',
      ),
    )
    expect(navigate).not.toHaveBeenCalled()
  })
})
