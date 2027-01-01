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
    expect(
      screen.getByRole('heading', { name: 'Bienvenue, Camille' }),
    ).toBeInTheDocument()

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
      await screen.findByRole('heading', { name: 'Bienvenue, Camille' }),
    ).toBeInTheDocument()
  })

  it('asks for a password only, the address shown and not sent again', async () => {
    answers({ ...SHARED, email: 'ami@example.test', installUrl: INSTALL })
    open()
    await readOn()
    expect(await screen.findByText('ami@example.test')).toBeVisible()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Nom')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Mot de passe'), PASSWORD)
    await userEvent.click(
      screen.getByRole('button', { name: 'Créer mon compte' }),
    )
    await vi.waitFor(() => expect(mocks.accept).toHaveBeenCalled())
    expect(mocks.accept.mock.calls[0][0].body).toMatchObject({
      name: 'Camille',
    })
    expect(mocks.accept.mock.calls[0][0].body.email).toBeUndefined()
    expect(welcomeFollowsEmail()).toBe(false)
  })
})

describe('an account that was not made (#1916)', () => {
  const tryOnce = async () => {
    await userEvent.click(
      screen.getByRole('button', { name: 'Créer mon compte' }),
    )
  }
  beforeEach(async () => {
    answers({ ...SHARED, email: 'ami@example.test', tester: false })
    open()
    await userEvent.type(await screen.findByLabelText('Mot de passe'), PASSWORD)
  })

  it('never says the link expired when no answer came, then gets in', async () => {
    mocks.accept.mockRejectedValueOnce(new TypeError('network'))
    await tryOnce()
    expect(
      await screen.findByText('Pas de connexion, réessaie'),
    ).toBeInTheDocument()
    mocks.accept.mockResolvedValueOnce({
      error: {},
      response: new Response(null, { status: 502 }),
    })
    await tryOnce()
    expect(
      await screen.findByText('Capi ne répond pas, réessaie'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/expiré/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'J’ai déjà un compte' }),
    ).toBeNull()
    await tryOnce()
    await vi.waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({ to: '/bienvenue' }),
    )
  })

  it('says a refused link expired or was used, and leads to the sign-in', async () => {
    mocks.accept.mockResolvedValueOnce({
      error: {},
      response: new Response(null, { status: 400 }),
    })
    await tryOnce()
    expect(
      await screen.findByText('Ce lien a expiré ou a déjà servi'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'J’ai déjà un compte' }),
    ).toHaveAttribute('href', '/auth')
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
