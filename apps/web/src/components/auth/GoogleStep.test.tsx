import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GoogleStep } from './GoogleStep'

const { openWithPassword, navigate, refresh } = vi.hoisted(() => ({
  openWithPassword: vi.fn(),
  navigate: vi.fn(),
  refresh: vi.fn(),
}))

const passkeys = vi.hoisted(() => ({
  passkeysSupported: vi.fn(() => true),
  signInWithPasskey: vi.fn(),
  cancelPasskeyCeremony: vi.fn(),
}))

vi.mock('#/lib/oidc', () => ({ openWithPassword }))
vi.mock('#/lib/passkeys', () => passkeys)
vi.mock('#/lib/proof-of-work', () => ({
  useProofOfWork: () => ({ ready: () => undefined }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({ refresh }) }))

describe('GoogleStep (#896)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    refresh.mockResolvedValue(undefined)
    navigate.mockResolvedValue(undefined)
    passkeys.passkeysSupported.mockReturnValue(true)
  })

  it('opens with Face ID first', async () => {
    passkeys.signInWithPasskey.mockResolvedValue({ status: 'ok' })
    const user = userEvent.setup()
    render(<GoogleStep onRestart={vi.fn()} />)
    expect(screen.getByText('Ouvrir mes données')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cet appareil' }))
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
    )
  })

  it('opens with the password, no code asked', async () => {
    openWithPassword.mockResolvedValue({ error: undefined })
    const user = userEvent.setup()
    render(<GoogleStep onRestart={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Mot de passe' }))
    await user.type(screen.getByLabelText('Mot de passe'), 'secret-password')
    await user.click(screen.getByRole('button', { name: 'Ouvrir' }))
    await waitFor(() =>
      expect(openWithPassword).toHaveBeenCalledWith(
        'secret-password',
        undefined,
      ),
    )
    expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' })
  })

  it('starts again when the step expired', async () => {
    openWithPassword.mockResolvedValue({
      error: { message: 'Sign in again' },
      response: new Response(null, { status: 401 }),
    })
    const onRestart = vi.fn()
    const user = userEvent.setup()
    render(<GoogleStep onRestart={onRestart} />)
    await user.click(screen.getByRole('button', { name: 'Mot de passe' }))
    await user.type(screen.getByLabelText('Mot de passe'), 'x')
    await user.click(screen.getByRole('button', { name: 'Ouvrir' }))
    await user.click(await screen.findByRole('button', { name: 'Recommencer' }))
    expect(onRestart).toHaveBeenCalled()
  })
})
