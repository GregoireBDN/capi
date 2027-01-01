import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { welcomeFollowsEmail } from '#/lib/welcome-resume'
import { InvitationSignUp } from './InvitationSignUp'

const mocks = vi.hoisted(() => ({
  preview: vi.fn(),
  accept: vi.fn(),
  navigate: vi.fn(),
  withPasskey: vi.fn(),
  passkeys: true,
}))
vi.mock('#/api', () => ({
  invitationSignUpControllerPreview: mocks.preview,
  invitationSignUpControllerAccept: mocks.accept,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('#/lib/auth-context', () => ({
  useAuth: () => ({ refresh: () => Promise.resolve() }),
}))
vi.mock('#/lib/passkeys', () => ({
  acceptInvitationWithPasskey: mocks.withPasskey,
  cancelPasskeyCeremony: vi.fn(),
  passkeysSupported: () => mocks.passkeys,
}))

/** Synthetic people and codes only. */
const SHARED: InvitationPreviewDto = {
  name: 'Camille',
  email: null,
  invitedBy: 'Dominique',
  tester: true,
  installUrl: null,
}
const INSTALL = 'https://testflight.example.test/join/synthetique'
const PASSWORD = 'une phrase de test bien longue'

const answers = (invitation: InvitationPreviewDto) =>
  mocks.preview.mockResolvedValue({
    data: invitation,
    response: new Response(null, { status: 200 }),
  })

const open = (hash = '#code=synthetique') => {
  window.history.replaceState(null, '', `/inscription${hash}`)
  return render(<InvitationSignUp />)
}

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  mocks.passkeys = true
  mocks.accept.mockResolvedValue({
    data: {},
    response: new Response(null, { status: 200 }),
  })
})

/** The screens a tester reads before the account (#1523). */
async function readOn() {
  for (const key of ['Suivant', 'Suivant', 'D’accord', 'C’est compris'])
    await userEvent.click(await screen.findByRole('button', { name: key }))
}

describe('a link to share (#1693)', () => {
  it('greets the friend by name, then asks for their own email', async () => {
    answers({ ...SHARED, installUrl: INSTALL })
    open()
    expect(
      await screen.findByRole('heading', { name: 'Camille' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Dominique')).toBeInTheDocument()
    expect(screen.queryByText(/arrive bientôt/)).not.toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: /1\. Installer l’app/ })[0],
    ).toHaveAttribute('href', INSTALL)

    await userEvent.click(
      screen.getByRole('button', { name: '2. Créer mon compte' }),
    )
    // Told before the account exists (#1523), one idea a screen.
    expect(
      screen.getByRole('heading', { name: 'Merci de tester Capi' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    await readOn()
    // The app takes a password: Face ID alone is not offered to its users.
    expect(
      screen.queryByRole('button', {
        name: /avec cet appareil|sans mot de passe$/i,
      }),
    ).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Mot de passe'), PASSWORD)
    const create = screen.getByRole('button', { name: 'Créer mon compte' })
    await userEvent.click(create)
    expect(await screen.findByText('Email invalide')).toBeInTheDocument()
    expect(mocks.accept).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Email'), 'camille@example.test')
    await userEvent.click(create)
    await vi.waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({ to: '/bienvenue' }),
    )
    expect(mocks.accept).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          code: 'synthetique',
          name: 'Camille',
          email: 'camille@example.test',
          password: PASSWORD,
        },
      }),
    )
    expect(welcomeFollowsEmail()).toBe(true)
  })

  it('still opens after a trip to TestFlight that reloaded the page', async () => {
    answers(SHARED)
    const first = open()
    await screen.findByRole('heading', { name: 'Camille' })
    // Nobody can install the app yet: said, with nothing to tap.
    expect(screen.getByText('L’app iPhone arrive bientôt')).toBeVisible()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(window.location.hash).toBe('')
    first.unmount()
    open('')
    expect(
      await screen.findByRole('heading', { name: 'Camille' }),
    ).toBeInTheDocument()
  })

  it('asks for the email before the passkey, and sends it', async () => {
    answers(SHARED)
    mocks.withPasskey.mockResolvedValue({ status: 'ok' })
    open()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Créer mon compte' }),
    )
    await readOn()
    const faceId = screen.getByRole('button', {
      name: /avec cet appareil|sans mot de passe$/i,
    })
    await userEvent.click(faceId)
    expect(mocks.withPasskey).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Email'), 'camille@example.test')
    await userEvent.click(faceId)
    expect(mocks.withPasskey).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'camille@example.test' }),
      expect.any(String),
    )
  })
})

describe('an emailed invitation (#546)', () => {
  it('tells a tester what is seen, then what never is', async () => {
    answers({ ...SHARED, email: 'ami@example.test' })
    open()
    const next = await screen.findByRole('button', { name: 'Suivant' })
    await userEvent.click(next)
    expect(
      screen.getByText(/Ton prénom, ton étape, ton temps\./),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Étape 2 sur 4')).toBeInTheDocument()
    await userEvent.click(next)
    expect(
      screen.getByRole('heading', { name: /Ton argent,/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Tu peux changer d’avis dans les réglages.'),
    ).toBeInTheDocument()
    // How to send a word, once and before the account (#1845).
    await userEvent.click(screen.getByRole('button', { name: 'D’accord' }))
    expect(
      screen.getByRole('heading', { name: /Dis-le avec la goutte/ }),
    ).toBeInTheDocument()
  })

  it('goes straight to the account when nothing is counted', async () => {
    answers({ ...SHARED, email: 'ami@example.test', tester: false })
    open()
    expect(
      await screen.findByRole('button', {
        name: /avec cet appareil|sans mot de passe$/i,
      }),
    ).toBeInTheDocument()
  })

  it('opens on the card, its address locked and not sent again', async () => {
    mocks.passkeys = false
    answers({ ...SHARED, email: 'ami@example.test', installUrl: INSTALL })
    open()
    await readOn()
    expect(await screen.findByLabelText('Email')).toHaveAttribute('readonly')
    expect(screen.getByText('Dominique vous invite')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Mot de passe'), PASSWORD)
    await userEvent.click(
      screen.getByRole('button', { name: 'Créer mon compte' }),
    )
    await vi.waitFor(() => expect(mocks.accept).toHaveBeenCalled())
    expect(mocks.accept.mock.calls[0][0].body.email).toBeUndefined()
    expect(welcomeFollowsEmail()).toBe(false)
  })
})

it('says sign-up is by invitation once the code is refused', async () => {
  mocks.preview.mockResolvedValue({
    error: {},
    response: new Response(null, { status: 400 }),
  })
  open()
  expect(
    await screen.findByRole('heading', { name: 'Sur invitation' }),
  ).toBeInTheDocument()
  expect(sessionStorage).toHaveLength(0)
})
