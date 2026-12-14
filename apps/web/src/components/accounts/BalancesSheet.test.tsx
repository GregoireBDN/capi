import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto } from '#/api/types.gen'
import { BalancesSheet, balanceOnlyAccounts } from './BalancesSheet'

const api = vi.hoisted(() => ({
  accountSnapshotsControllerUpsert: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))

/** Synthetic data only. */
function account(overrides: Partial<AccountDto>): AccountDto {
  return {
    id: 'a0000000-0000-4000-8000-000000000001',
    name: 'Livret test',
    type: 'savings',
    institution: null,
    position: 0,
    archivedAt: null,
    balanceCents: 4_100_00,
    balanceDate: '2026-11-02',
    cryptoSource: null,
    cryptoProvider: null,
    cryptoSyncedAt: null,
    investedBaseCents: null,
    investedBaseOn: null,
    openedOn: null,
    balanceOnly: true,
    expiresOn: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  }
}

const LIVRET = account({})
const JOINT = account({
  id: 'a0000000-0000-4000-8000-000000000002',
  name: 'Compte joint test',
  type: 'checking',
  balanceCents: 610_00,
})

describe('BalancesSheet (#775)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'))
    api.accountSnapshotsControllerUpsert.mockReset()
    api.accountSnapshotsControllerUpsert.mockImplementation(
      ({
        path,
        body,
      }: {
        path: { date: string }
        body: { valueCents: number }
      }) =>
        Promise.resolve({
          data: { id: 's', date: path.date, ...body },
          response: new Response(null, { status: 200 }),
        }),
    )
  })

  afterEach(() => vi.useRealTimers())

  it('keeps the open « Solde seul » accounts only', () => {
    expect(
      balanceOnlyAccounts([
        LIVRET,
        account({ id: 'x', balanceOnly: false }),
        account({ id: 'y', archivedAt: '2026-11-01T00:00:00.000Z' }),
      ]),
    ).toEqual([LIVRET])
  })

  it('saves only the balances typed, as of today', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onOpenChange = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BalancesSheet
          open
          onOpenChange={onOpenChange}
          accounts={[LIVRET, JOINT]}
        />
      </QueryClientProvider>,
    )
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.type(screen.getByLabelText(/Livret test/), '4250')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledTimes(1)
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: LIVRET.id, date: '2026-12-05' },
        body: { valueCents: 4_250_00, contributionsCents: null, note: null },
      }),
    )
    expect(toast.success).toHaveBeenCalledWith('1 solde à jour')
  })
})
