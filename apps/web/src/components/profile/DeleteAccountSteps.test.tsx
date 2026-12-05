import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DeleteAccountSteps } from './DeleteAccountSteps'

const api = vi.hoisted(() => ({
  profileControllerRemove: vi.fn(),
  authControllerLogin: vi.fn(),
  passkeysControllerList: vi.fn(),
}))
const passkeys = vi.hoisted(() => ({
  passkeysSupported: vi.fn(() => true),
  signInWithPasskey: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('#/lib/passkeys', () => passkeys)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })
const reauthRequired = () =>
  Promise.resolve({
    error: { message: ['Recent authentication required'] },
    response: new Response(null, { status: 403 }),
  })

function renderSteps(onDeleted = vi.fn(() => Promise.resolve())) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <DeleteAccountSteps email="owner@example.test" onDeleted={onDeleted} />
    </QueryClientProvider>,
  )
  return onDeleted
}

type User = ReturnType<typeof userEvent.setup>

/** Step 1 then Face ID: lands on the last step. */
async function reachLastStep(user: User) {
  await user.click(screen.getByRole('button', { name: 'Continuer' }))
  await user.click(await screen.findByRole('button', { name: 'Face ID' }))
  await screen.findByLabelText(/Tapez/)
}

async function typeAndDelete(user: User, word = 'supprimer') {
  await user.type(screen.getByLabelText(/Tapez/), word)
  await user.click(
    screen.getByRole('button', { name: 'Supprimer définitivement' }),
  )
}

beforeAll(() => {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  passkeys.passkeysSupported.mockReturnValue(true)
  passkeys.signInWithPasskey.mockResolvedValue({
    status: 'ok',
    data: undefined,
  })
  api.passkeysControllerList.mockImplementation(() =>
    ok([{ id: 'passkey-1', name: 'iPhone' }]),
  )
})

describe('DeleteAccountSteps', () => {
  it('says what is deleted and how long backups keep a copy', () => {
    renderSteps()
    expect(screen.getByText('Tout sera effacé')).toBeInTheDocument()
    expect(
      screen.getByText('Toutes vos données, tout de suite'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Sauvegardes : 12 mois au plus'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Annuler' })).toHaveAttribute(
      'href',
      '/settings',
    )
  })

  it('asks for Face ID every time, then the word, then deletes', async () => {
    api.profileControllerRemove.mockImplementation(() => ok(undefined, 204))
    const user = userEvent.setup()
    const onDeleted = renderSteps()

    await reachLastStep(user)
    expect(passkeys.signInWithPasskey).toHaveBeenCalledTimes(1)
    expect(api.profileControllerRemove).not.toHaveBeenCalled()
    await typeAndDelete(user)

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(api.profileControllerRemove).toHaveBeenCalledTimes(1)
  })

  it('keeps the delete button off until SUPPRIMER is typed', async () => {
    const user = userEvent.setup()
    renderSteps()
    await reachLastStep(user)

    const button = screen.getByRole('button', {
      name: 'Supprimer définitivement',
    })
    expect(button).toBeDisabled()
    await user.type(screen.getByLabelText(/Tapez/), 'SUPPR')
    expect(button).toBeDisabled()
    await user.type(screen.getByLabelText(/Tapez/), 'IMER')
    expect(button).toBeEnabled()
  })

  it('confirms with the password when there is no passkey', async () => {
    api.passkeysControllerList.mockImplementation(() => ok([]))
    api.authControllerLogin.mockImplementation(() => ok({}))
    const user = userEvent.setup()
    renderSteps()

    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(screen.queryByRole('button', { name: 'Face ID' })).toBeNull()
    await user.type(screen.getByLabelText('Mot de passe'), 'secret')
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))

    await screen.findByLabelText(/Tapez/)
    expect(api.authControllerLogin).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { email: 'owner@example.test', password: 'secret' },
      }),
    )
  })

  it('stays on the identity step after a wrong password', async () => {
    api.passkeysControllerList.mockImplementation(() => ok([]))
    api.authControllerLogin.mockImplementation(() =>
      Promise.resolve({
        error: { message: 'Invalid credentials' },
        response: new Response(null, { status: 401 }),
      }),
    )
    const user = userEvent.setup()
    renderSteps()

    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    await user.type(screen.getByLabelText('Mot de passe'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Confirmer' }))

    expect(
      await screen.findByText('Mot de passe incorrect.'),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText(/Tapez/)).toBeNull()
  })

  it('goes back to Face ID when the sign-in got too old', async () => {
    api.profileControllerRemove.mockImplementation(reauthRequired)
    const user = userEvent.setup()
    const onDeleted = renderSteps()

    await reachLastStep(user)
    await typeAndDelete(user)

    expect(
      await screen.findByRole('button', { name: 'Face ID' }),
    ).toBeInTheDocument()
    expect(onDeleted).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('keeps the account when the deletion fails for another reason', async () => {
    api.profileControllerRemove.mockImplementation(() =>
      Promise.resolve({
        error: { message: 'Internal server error' },
        response: new Response(null, { status: 500 }),
      }),
    )
    const user = userEvent.setup()
    const onDeleted = renderSteps()

    await reachLastStep(user)
    await typeAndDelete(user)

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Impossible de supprimer le compte',
      ),
    )
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('explains the refusal to the last admin while others have an account', async () => {
    api.profileControllerRemove.mockImplementation(() =>
      Promise.resolve({
        error: {
          message:
            'The last admin cannot delete their account while other users exist',
        },
        response: new Response(null, { status: 409 }),
      }),
    )
    const user = userEvent.setup()
    const onDeleted = renderSteps()

    await reachLastStep(user)
    await typeAndDelete(user)

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('Administrateur'),
      ),
    )
    expect(onDeleted).not.toHaveBeenCalled()
  })
})
