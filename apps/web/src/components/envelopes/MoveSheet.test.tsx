import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MoveSheet } from './MoveSheet'

const api = vi.hoisted(() => ({
  envelopesControllerForAccount: vi.fn(),
  envelopesControllerList: vi.fn(),
  envelopesControllerMove: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const ok = (data: unknown) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

const TRIP = { name: 'Voyage exemple', icon: 'plane', color: '#eb6834' }
const CAR = { name: 'Voiture exemple', icon: 'car', color: '#2a78d6' }

beforeEach(() => {
  api.envelopesControllerForAccount.mockReturnValue(
    ok({
      freeCents: 80_000,
      envelopes: [{ ...TRIP, envelopeId: 'e-1', amountCents: 50_000 }],
    }),
  )
  api.envelopesControllerList.mockReturnValue(
    ok([
      { ...TRIP, id: 'e-1' },
      { ...CAR, id: 'e-2' },
    ]),
  )
  api.envelopesControllerMove.mockReturnValue(ok({}))
})
afterEach(() => vi.clearAllMocks())

async function openPanel() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MoveSheet open onOpenChange={vi.fn()} accountId="a-1" />
    </QueryClientProvider>,
  )
  const dialog = await screen.findByRole('dialog', { name: 'Déplacer' })
  await within(dialog).findByRole('button', { name: /^De Voyage exemple/ })
  return within(dialog)
}

const lastMove = () => api.envelopesControllerMove.mock.lastCall?.[0].body

describe('MoveSheet (#428, #1632)', () => {
  it('takes from the fullest envelope, once it knows where to', async () => {
    const user = userEvent.setup()
    const { getByRole, getByLabelText, getByText } = await openPanel()
    await user.type(getByLabelText('Montant'), '120')
    expect(getByText('Après le déplacement').nextSibling).toHaveTextContent(
      /^380/,
    )
    expect(getByRole('button', { name: 'Déplacer' })).toBeDisabled()

    await user.click(getByRole('button', { name: /^Vers/ }))
    await user.click(getByRole('radio', { name: 'Voiture exemple' }))
    await user.click(getByRole('button', { name: 'Déplacer' }))
    await waitFor(() =>
      expect(lastMove()).toEqual(
        expect.objectContaining({
          accountId: 'a-1',
          fromEnvelopeId: 'e-1',
          toEnvelopeId: 'e-2',
          amountCents: 12_000,
        }),
      ),
    )
  })

  it('takes from what is in no envelope, never more than there is', async () => {
    const user = userEvent.setup()
    const { getByRole, getByLabelText } = await openPanel()
    await user.click(getByRole('button', { name: /^Vers/ }))
    await user.click(getByRole('radio', { name: 'Libre' }))
    // Money can't go where it comes from: « Vers » asks again.
    await user.click(getByRole('button', { name: /^De Voyage exemple/ }))
    await user.click(getByRole('radio', { name: /^Libre/ }))
    expect(
      getByRole('button', { name: 'Vers Choisir une enveloppe' }),
    ).toBeVisible()

    await user.type(getByLabelText('Montant'), '900')
    expect(getByLabelText('Montant')).toHaveAccessibleDescription(/800/)
    expect(getByRole('button', { name: /^De Libre/ })).toHaveTextContent(
      /800,00.€ disponibles/,
    )
    await user.click(
      getByRole('button', { name: /^Prendre le maximum.: 800.€$/ }),
    )
    expect(getByLabelText('Montant')).toHaveValue('800')
  })
})
