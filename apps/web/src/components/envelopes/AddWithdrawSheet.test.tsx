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
  icon: 'plane',
  color: '#eb6834',
  totalCents: 12_345,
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

describe('AddWithdrawSheet (#1556, #1632)', () => {
  it('opens on the envelope, takes all there is on the account chosen', async () => {
    const user = userEvent.setup()
    renderSheet('add')
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter' })
    const { getByRole, findByRole, getByLabelText, getByText } = within(dialog)
    expect(getByText('Vacances exemple')).toBeVisible()
    expect(getByRole('button', { name: 'Ajouter' })).toBeDisabled()
    // The account with the most money is chosen by itself.
    await user.click(await findByRole('button', { name: /^Compte Livret/ }))
    expect(getByRole('radio', { name: /^Livret/ })).toBeChecked()
    expect(getByRole('radio', { name: /^Courant/ })).toHaveAccessibleName(
      /200,50.€ disponibles/,
    )
    await user.click(getByRole('radio', { name: /^Courant/ }))

    // What can be taken is said on the account itself.
    expect(getByRole('button', { name: /^Compte Courant/ })).toHaveTextContent(
      /200,50.€ disponibles/,
    )
    expect(getByText('Après l’ajout').nextSibling).toHaveTextContent('—')
    const most = getByRole('button', {
      name: /^Prendre le maximum.: 200,50.€$/,
    })
    expect(most).toHaveAttribute('aria-pressed', 'false')
    await user.click(most)
    expect(getByLabelText('Montant')).toHaveValue('200,50')
    expect(most).toHaveAttribute('aria-pressed', 'true')
    expect(getByText('Déjà de côté').nextSibling).toHaveTextContent(/^123,45/)
    expect(getByText('Après l’ajout').nextSibling).toHaveTextContent(/^323,95/)
    await user.click(getByRole('button', { name: 'Ajouter' }))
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

  it('says at once when more is taken than the envelope holds', async () => {
    const user = userEvent.setup()
    renderSheet('withdraw')
    const dialog = await screen.findByRole('dialog', { name: 'Retirer' })
    const { getByRole, findByRole, getByLabelText, getByText, queryByText } =
      within(dialog)
    await findByRole('button', { name: /^Compte Livret/ })
    const amount = getByLabelText('Montant')
    await user.type(amount, '23,45')
    expect(getByText('Après le retrait').nextSibling).toHaveTextContent(/^100/)
    await user.clear(amount)
    expect(amount).toBeValid()
    await user.type(amount, '200')
    expect(amount).toBeInvalid()
    // In the place of what would be left, never under it.
    expect(amount).toHaveAccessibleDescription(/^Au plus sur Livret.*123,45/)
    expect(getByText('De côté')).toBeVisible()
    expect(queryByText('Après le retrait')).toBeNull()
    expect(getByRole('button', { name: 'Retirer' })).toBeDisabled()
    await user.click(getByRole('button', { name: /^Prendre le maximum/ }))
    expect(amount).toBeValid()
    expect(getByRole('button', { name: 'Retirer' })).toBeEnabled()
  })
})
