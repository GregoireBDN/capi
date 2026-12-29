import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto } from '#/api/types.gen'
import { BalancesSheet } from './BalancesSheet'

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

describe('BalancesSheet (#775, #1635)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'))
    toast.success.mockReset()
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

  function show(accounts: AccountDto[]) {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onOpenChange = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BalancesSheet open onOpenChange={onOpenChange} accounts={accounts} />
      </QueryClientProvider>,
    )
    return { user, onOpenChange }
  }
  const key = (name: string) => screen.getByRole('button', { name })
  const figure = () => screen.getByRole('textbox')
  const saved = (id: string, valueCents: number) =>
    expect.objectContaining({
      path: { id, date: '2026-12-05' },
      body: { valueCents, contributionsCents: null, note: null },
    })

  it('asks one account for its balance, beside the last one', async () => {
    const { user, onOpenChange } = show([LIVRET])
    expect(screen.getByText('Solde du 2 nov.')).toBeVisible()
    expect(key('Enregistrer')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Suivant' })).toBeNull()

    await user.type(figure(), '4250')
    await user.click(key('Enregistrer'))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledTimes(1)
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      saved(LIVRET.id, 4_250_00),
    )
  })

  it('goes from one account to the next, and saves only the balances typed', async () => {
    const { user, onOpenChange } = show([LIVRET, JOINT])
    // Passed over: it keeps its balance.
    await user.click(key('Suivant'))
    expect(figure()).toHaveAccessibleName(/Compte joint test/)
    expect(figure()).toHaveFocus()
    expect(key('Enregistrer')).toBeDisabled()

    await user.type(figure(), '580')
    await user.click(key('Enregistrer'))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledTimes(1)
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      saved(JOINT.id, 580_00),
    )
    expect(toast.success).toHaveBeenCalledWith('1 solde à jour')
  })

  it('turns back to an account from its badge, with what was typed', async () => {
    const { user, onOpenChange } = show([LIVRET, JOINT])
    await user.type(figure(), '4250')
    await user.click(key('Suivant'))
    // Below zero before a digit is typed: the card says so.
    await user.click(screen.getByRole('switch', { name: 'À découvert' }))
    expect(screen.getByText('À découvert')).toBeVisible()
    await user.type(figure(), '20')
    await user.click(key('Livret test, solde tapé'))
    expect(figure()).toHaveDisplayValue(/^4\s250$/)

    // Every other balance is typed: no need to go through them again.
    await user.click(key('Enregistrer'))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(api.accountSnapshotsControllerUpsert.mock.calls).toEqual([
      [saved(LIVRET.id, 4_250_00)],
      [saved(JOINT.id, -20_00)],
    ])
    expect(toast.success).toHaveBeenCalledWith('2 soldes à jour')
  })
})
