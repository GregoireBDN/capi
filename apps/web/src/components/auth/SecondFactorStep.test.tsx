import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { SecondFactorStep } from './SecondFactorStep'

const api = vi.hoisted(() => ({
  secondFactorControllerSendEmail: vi.fn(),
  secondFactorControllerVerify: vi.fn(),
}))
const passkeys = vi.hoisted(() => ({
  passkeysSupported: vi.fn(() => true),
  signInWithPasskey: vi.fn(),
}))

vi.mock('#/api', () => api)
vi.mock('#/lib/passkeys', () => passkeys)

const ok = (data: unknown) => ({
  data,
  error: undefined,
  response: new Response(null, { status: 200 }),
})

function setup(challenge = { token: 't', passkey: true, totp: true }) {
  const onSignedIn = vi.fn()
  const onRestart = vi.fn()
  render(
    <SecondFactorStep
      challenge={challenge}
      onSignedIn={onSignedIn}
      onRestart={onRestart}
    />,
  )
  return { user: userEvent.setup(), onSignedIn, onRestart }
}

beforeAll(() => {
  // The code boxes (input-otp) measure themselves.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  document.elementFromPoint = () => null
})

// input-otp ends with a short timer: let it run before jsdom goes away.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 200)))

describe('SecondFactorStep (#566)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    passkeys.passkeysSupported.mockReturnValue(true)
  })

  it('lists the methods first and sends no email before it is chosen', async () => {
    setup()
    for (const name of [
      'Cet appareil',
      'Authentificateur',
      'Code par email',
      'Code de récupération',
    ])
      expect(
        await screen.findByRole('button', { name: new RegExp(name) }),
      ).toBeInTheDocument()
    expect(api.secondFactorControllerSendEmail).not.toHaveBeenCalled()
  })

  it('leaves out Face ID and the app when the account has neither', async () => {
    setup({ token: 't', passkey: false, totp: false })
    await screen.findByRole('button', { name: /Code par email/ })
    expect(screen.queryByRole('button', { name: /Cet appareil/ })).toBeNull()
    expect(
      screen.queryByRole('button', { name: /Authentificateur/ }),
    ).toBeNull()
  })

  it('passes the step’s token to Face ID, so the password’s data key goes on', async () => {
    passkeys.signInWithPasskey.mockResolvedValue({ status: 'ok' })
    const { user, onSignedIn } = setup()
    await user.click(await screen.findByRole('button', { name: /Cet appareil/ }))
    expect(passkeys.signInWithPasskey).toHaveBeenCalledWith({ challenge: 't' })
    await waitFor(() => expect(onSignedIn).toHaveBeenCalled())
  })

  it('sends the email once chosen, signs in with six digits, and « Autre méthode » goes back', async () => {
    api.secondFactorControllerSendEmail.mockResolvedValue(
      ok({ emailSent: true, demoCode: '123456' }),
    )
    api.secondFactorControllerVerify.mockResolvedValue(ok({ success: true }))
    const { user, onSignedIn } = setup()

    await user.click(
      await screen.findByRole('button', { name: /Code par email/ }),
    )
    expect(api.secondFactorControllerSendEmail).toHaveBeenCalledWith({
      body: { token: 't' },
      throwOnError: false,
    })
    expect(screen.getByText('123456')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Autre méthode' }))
    expect(screen.getByRole('list', { name: 'Méthodes' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Authentificateur/ }))
    await user.type(screen.getByLabelText('Code de l’app'), '042917')
    await waitFor(() => expect(onSignedIn).toHaveBeenCalled())
    expect(api.secondFactorControllerVerify).toHaveBeenCalledWith({
      body: { token: 't', code: '042917' },
      throwOnError: false,
    })
  })

  it('says the code is wrong, and goes back to the password once the step expired', async () => {
    api.secondFactorControllerVerify
      .mockResolvedValueOnce({
        data: undefined,
        error: { message: 'Invalid code' },
        response: new Response(null, { status: 401 }),
      })
      .mockResolvedValueOnce({
        data: undefined,
        error: { message: 'Sign in again' },
        response: new Response(null, { status: 401 }),
      })
    const { user, onRestart } = setup()
    await user.click(
      await screen.findByRole('button', { name: /Authentificateur/ }),
    )
    await user.type(screen.getByLabelText('Code de l’app'), '111111')
    expect(await screen.findByText('Code incorrect')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Code de l’app'), '222222')
    await waitFor(() => expect(onRestart).toHaveBeenCalled())
  })
})
