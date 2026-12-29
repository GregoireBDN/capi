import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { AddWithdrawSheet } from './AddWithdrawSheet'
import type { AddOrWithdraw } from './AddWithdrawSheet'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  envelopesControllerForAccount: vi.fn(),
  envelopesControllerMove: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const ok = (data: unknown) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

const envelope = {
  id: 'e-1',
  name: 'Vacances exemple',
  accounts: [{ accountId: 'a-2', accountName: 'Livret', amountCents: 12_345 }],
} as EnvelopeDetailDto

function renderSheet(mode: AddOrWithdraw) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AddWithdrawSheet mode={mode} onClose={vi.fn()} envelope={envelope} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.accountsControllerList.mockReturnValue(
    ok([
      { id: 'a-1', name: 'Courant', type: 'checking', archivedAt: null },
      { id: 'a-2', name: 'Livret', type: 'savings', archivedAt: null },
    ]),
  )
  api.envelopesControllerForAccount.mockImplementation(
    ({ path }: { path: { id: string } }) =>
      ok({ freeCents: path.id === 'a-1' ? 20_050 : 90_000 }),
  )
  api.envelopesControllerMove.mockReturnValue(ok({}))
})
afterEach(() => vi.clearAllMocks())

describe('AddWithdrawSheet (#1556)', () => {
  it('opens on the amount, then each account with what is free on it', async () => {
    const user = userEvent.setup()
    renderSheet('add')
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter' })
    const all = within(dialog).getByRole('button', { name: 'Tout' })
    await waitFor(() => expect(all).toBeEnabled())
    // The account with the most free money is chosen by itself.
    const livret = within(dialog).getByRole('radio', { name: /^Livret/ })
    expect(livret).toBeChecked()
    expect(livret).toHaveAccessibleName(/900,00.€ libres/)

    await user.click(within(dialog).getByRole('radio', { name: /^Courant/ }))
    await user.click(all)
    expect(within(dialog).getByLabelText('Montant')).toHaveValue('200,50')
    await user.click(within(dialog).getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(api.envelopesControllerMove).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            accountId: 'a-1',
            toEnvelopeId: 'e-1',
            amountCents: 20_050,
          }),
        }),
      ),
    )
  })

  it('shows the only account holding money, and never takes more', async () => {
    const user = userEvent.setup()
    renderSheet('withdraw')
    const dialog = await screen.findByRole('dialog', { name: 'Retirer' })
    expect(
      await within(dialog).findByRole('radio', { name: /^Livret/ }),
    ).toHaveAccessibleName(/123,45.€ de côté/)
    await user.type(within(dialog).getByLabelText('Montant'), '200')
    await user.click(within(dialog).getByRole('button', { name: 'Retirer' }))
    expect(within(dialog).getByLabelText('Montant')).toBeInvalid()
    expect(api.envelopesControllerMove).not.toHaveBeenCalled()
  })
})
