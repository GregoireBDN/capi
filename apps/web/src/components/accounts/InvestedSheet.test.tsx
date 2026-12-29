import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto } from '#/api/types.gen'
import { InvestedSheet } from './InvestedSheet'
import { pickPanelDay } from '#/test/date-field'

const api = vi.hoisted(() => ({
  accountSnapshotsControllerSetInvestedBase: vi.fn(),
  accountSnapshotsControllerClearInvestedBase: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))

/** Synthetic data only. */
const ID = 'b0000000-0000-4000-8000-000000000360'

function account(overrides: Partial<AccountDto> = {}): AccountDto {
  return {
    id: ID,
    name: 'PEA test',
    type: 'brokerage',
    institution: 'Banque test',
    position: 0,
    archivedAt: null,
    balanceCents: null,
    balanceDate: null,
    cryptoSource: null,
    cryptoProvider: null,
    cryptoSyncedAt: null,
    investedBaseCents: null,
    investedBaseOn: null,
    openedOn: null,
    balanceOnly: false,
    expiresOn: null,
    createdAt: '2026-11-06T10:00:00.000Z',
    updatedAt: '2026-11-06T10:00:00.000Z',
    ...overrides,
  }
}

function ok<T>(data: T) {
  return Promise.resolve({
    data,
    response: new Response(null, { status: 200 }),
  })
}

function renderSheet(props: {
  account: AccountDto
  contributionsCents?: number | null
  onOpenChange?: (open: boolean) => void
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <InvestedSheet
        open
        onOpenChange={props.onOpenChange ?? vi.fn()}
        account={props.account}
        performance={{
          contributionsCents: props.contributionsCents ?? null,
          linkedTransfersCount: 0,
          valueCents: 1_430_000,
          valueDate: '2026-10-31',
        }}
      />
    </QueryClientProvider>,
  )
}

describe('InvestedSheet', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-06T10:00:00Z'))
    for (const fn of Object.values(api)) fn.mockReset()
    for (const fn of [toast, toast.success, toast.error]) fn.mockReset()
    api.accountSnapshotsControllerSetInvestedBase.mockImplementation(() =>
      ok({}),
    )
    api.accountSnapshotsControllerClearInvestedBase.mockImplementation(() =>
      ok({}),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('takes the amount and the day at once, with « Annuler » (#360, #1279)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onOpenChange = vi.fn()
    renderSheet({ account: account(), onOpenChange })

    // Greyed out until an amount is typed.
    const save = screen.getByRole('button', { name: 'Enregistrer' })
    expect(save).toBeDisabled()
    await user.type(
      screen.getByRole('textbox', { name: 'Versements moins retraits' }),
      '13 800',
    )

    // The latest value's day by default, or another.
    expect(
      screen.getByRole('button', { name: 'Versé jusqu’au Samedi 31 oct.' }),
    ).toBeInTheDocument()
    // The card says what it leaves (#1634).
    expect(screen.getByText('Gagné').parentElement).toHaveTextContent(/500/)
    await pickPanelDay(user, 'Versé jusqu’au', '2026-01-02')
    // A click on a day goes back to the form, with the amount kept.
    expect(
      screen.getByRole('button', { name: /^Versé jusqu’au Vendredi 2 janv/ }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(
        api.accountSnapshotsControllerSetInvestedBase,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: ID },
          body: { amountCents: 1_380_000, on: '2026-01-02' },
        }),
      ),
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(toast.success).toHaveBeenCalledWith(
      'Montant enregistré',
      expect.anything(),
    )
    // « Annuler » removes it again: there was none.
    const [, options] = toast.success.mock.calls[0] as [
      string,
      { action: { onClick: () => void } },
    ]
    options.action.onClick()
    await waitFor(() =>
      expect(
        api.accountSnapshotsControllerClearInvestedBase,
      ).toHaveBeenCalled(),
    )
  })

  it('starts from the current base and can remove it', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderSheet({
      account: account({
        type: 'life_insurance',
        investedBaseCents: 500_000,
        investedBaseOn: '2026-06-30',
        openedOn: null,
        balanceOnly: false,
      }),
      contributionsCents: 520_000,
    })

    expect(
      screen.getByRole('textbox', { name: 'Versements moins retraits' }),
    ).toHaveValue('5\u202f000')
    expect(
      screen.getByRole('button', { name: 'Versé jusqu’au Mardi 30 juin' }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Retirer le montant investi' }),
    )
    await waitFor(() =>
      expect(
        api.accountSnapshotsControllerClearInvestedBase,
      ).toHaveBeenCalled(),
    )
    expect(toast.success).toHaveBeenCalledWith(
      'Montant retiré',
      expect.anything(),
    )
  })
})
