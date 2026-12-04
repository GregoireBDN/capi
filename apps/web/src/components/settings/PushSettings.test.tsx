import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PushSettings } from './PushSettings'

const push = vi.hoisted(() => ({
  readPushState: vi.fn(),
  turnPushOn: vi.fn(),
  turnPushOff: vi.fn(),
  sendTestPush: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/lib/pwa/push', () => push)
vi.mock('sonner', () => ({ toast }))

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/appareil'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('PushSettings (#721)', () => {
  it('shows nothing where Web Push does not exist', () => {
    push.readPushState.mockResolvedValue({
      state: 'unsupported',
      endpoint: null,
    })
    const { container } = render(<PushSettings />)
    expect(container).toBeEmptyDOMElement()
  })

  it('asks an iPhone in Safari to add Capi to the home screen first', async () => {
    push.readPushState.mockResolvedValue({
      state: 'install-first',
      endpoint: null,
    })
    render(<PushSettings />)
    expect(
      await screen.findByText('Ajoutez Capi à l’écran d’accueil'),
    ).toBeInTheDocument()
  })

  it('turns this device on, then sends a test to it', async () => {
    push.readPushState.mockResolvedValue({ state: 'off', endpoint: null })
    push.turnPushOn.mockResolvedValue({ state: 'on', endpoint: ENDPOINT })
    push.sendTestPush.mockResolvedValue('sent')
    render(<PushSettings />)

    const toggle = await screen.findByRole('switch', {
      name: 'Notifications sur cet appareil',
    })
    expect(screen.queryByText('Envoyer un essai')).not.toBeInTheDocument()
    await userEvent.click(toggle)
    expect(push.turnPushOn).toHaveBeenCalledOnce()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Envoyer un essai' }),
    )
    expect(push.sendTestPush).toHaveBeenCalledWith(ENDPOINT)
    expect(toast.success).toHaveBeenCalledWith('Essai envoyé')
  })

  it('says when the user refused notifications', async () => {
    push.readPushState.mockResolvedValue({ state: 'off', endpoint: null })
    push.turnPushOn.mockResolvedValue({ state: 'denied', endpoint: null })
    render(<PushSettings />)
    await userEvent.click(
      await screen.findByRole('switch', {
        name: 'Notifications sur cet appareil',
      }),
    )
    expect(toast.error).toHaveBeenCalledWith(
      'Notifications refusées dans les réglages du téléphone',
    )
    expect(
      await screen.findByText('Refusées dans les réglages du téléphone'),
    ).toBeInTheDocument()
  })
})
