import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminUserDto } from '#/api/types.gen'
import { UsersAdminPage } from './UsersAdminPage'

const api = vi.hoisted(() => ({
  adminUsersControllerList: vi.fn(),
  adminUsersControllerSuspend: vi.fn(),
  adminUsersControllerReactivate: vi.fn(),
  adminUsersControllerRemove: vi.fn(),
  emailAdminControllerStatus: vi.fn(),
  emailAdminControllerSendTest: vi.fn(),
  invitationsControllerCreate: vi.fn(),
  invitationsControllerResend: vi.fn(),
  invitationsControllerCancel: vi.fn(),
  invitationsControllerList: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('#/lib/auth-context', () => ({
  useAuth: () => ({ user: { email: 'admin@example.test' } }),
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

const base = {
  role: 'user',
  you: false,
  createdAt: '2026-11-01T10:00:00.000Z',
  invitationId: null,
  invitationExpiresAt: null,
  invitationRemovedAt: null,
  invitationShared: false,
  testerSince: null,
  usageRefused: false,
} as const

/** Synthetic users only. */
const USERS: AdminUserDto[] = [
  {
    ...base,
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Admin Test',
    email: 'admin@example.test',
    role: 'admin',
    you: true,
    state: 'active',
    accounts: 3,
    lastSignInAt: new Date().toISOString(),
  },
  {
    ...base,
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Ami Fictif',
    email: 'ami@example.test',
    state: 'active',
    accounts: 2,
    lastSignInAt: null,
  },
  {
    ...base,
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Invitée Fictive',
    email: 'invitee@example.test',
    state: 'invited',
    accounts: null,
    lastSignInAt: null,
    invitationId: '00000000-0000-4000-8000-000000000009',
    invitationExpiresAt: '2099-01-01T00:00:00.000Z',
    invitationRemovedAt: '2099-01-31T00:00:00.000Z',
  },
]

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <UsersAdminPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.adminUsersControllerList.mockImplementation(() => ok(USERS))
  api.emailAdminControllerStatus.mockImplementation(() =>
    ok({ admin: true, configured: true, from: 'capi@example.test' }),
  )
})

/** Réglages › Utilisateurs (#560). */
describe('UsersAdminPage', () => {
  it('lists the users with counts, the admin’s own row not opening', async () => {
    renderPage()
    await screen.findByText('Admin Test')
    const list = screen.getByRole('list', { name: 'Utilisateurs' })
    expect(within(list).getByText('Admin')).toBeInTheDocument()
    expect(
      within(list).queryByRole('button', { name: /Admin Test/ }),
    ).not.toBeInTheDocument()
    expect(
      within(list).getByRole('button', { name: /Ami Fictif/ }),
    ).toBeInTheDocument()
    expect(within(list).getByText(/invité/)).toBeInTheDocument()
  })

  it('suspends from the user’s sheet', async () => {
    api.adminUsersControllerSuspend.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        response: new Response(null, { status: 204 }),
      }),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Ami Fictif/ }),
    )
    expect(await screen.findByText(/^2\scomptes$/)).toBeInTheDocument()
    expect(screen.getByText('Jamais connecté')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Suspendre' }))
    expect(api.adminUsersControllerSuspend).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: USERS[1].id } }),
    )
  })

  it('offers « Renvoyer » and « Annuler » for an invitation', async () => {
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Invitée Fictive/ }),
    )
    expect(
      await screen.findByRole('button', { name: 'Renvoyer' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Supprimer' }),
    ).not.toBeInTheDocument()
  })

  it('makes a link to share from a first name alone (#1693)', async () => {
    const link = 'https://capi.example.test/inscription#code=synthetique'
    const share = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    })
    api.invitationsControllerCreate.mockImplementation(() =>
      ok(
        {
          invitation: { name: 'Camille', email: null, shared: true },
          emailed: false,
          link,
        },
        201,
      ),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Inviter/ }),
    )
    await userEvent.type(screen.getByLabelText('Prénom'), 'Camille')
    await userEvent.click(
      screen.getByRole('button', { name: 'Créer son lien' }),
    )
    expect(await screen.findByText('Le lien de Camille')).toBeInTheDocument()
    expect(api.invitationsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({ body: { name: 'Camille', email: undefined } }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Partager le lien' }),
    )
    expect(share).toHaveBeenCalledWith({
      text: 'Camille, j’aimerais ton avis sur mon app.',
      url: link,
    })
    Reflect.deleteProperty(navigator, 'share')
  })

  it('sends the invitation when an email is given', async () => {
    api.invitationsControllerCreate.mockImplementation(() =>
      ok(
        {
          invitation: { name: 'Camille', email: 'camille@example.test' },
          emailed: true,
          link: null,
        },
        201,
      ),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Inviter/ }),
    )
    await userEvent.type(screen.getByLabelText('Prénom'), 'Camille')
    await userEvent.type(
      screen.getByLabelText(/^Email/),
      'camille@example.test',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Envoyer l’invitation' }),
    )
    expect(await screen.findByText(/Envoyée à/)).toBeInTheDocument()
    expect(screen.queryByText(/Le lien de/)).not.toBeInTheDocument()
  })

  it('gives a new link for an invitation to share', async () => {
    api.adminUsersControllerList.mockImplementation(() =>
      ok([{ ...USERS[2], email: null, invitationShared: true }]),
    )
    api.invitationsControllerResend.mockImplementation(() =>
      ok({ invitation: {}, emailed: false, link: 'https://x.test/#code=b' }),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Invitée Fictive/ }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nouveau lien' }),
    )
    expect(
      await screen.findByText('Le lien de Invitée Fictive'),
    ).toBeInTheDocument()
  })

  it('says when an expired invitation goes by itself (#759)', async () => {
    api.adminUsersControllerList.mockImplementation(() =>
      ok([
        {
          ...USERS[2],
          invitationExpiresAt: '2026-01-01T09:00:00.000Z',
          invitationRemovedAt: '2026-01-31T09:00:00.000Z',
        },
      ]),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Invitée Fictive/ }),
    )
    expect(await screen.findByText('Lien expiré')).toBeInTheDocument()
    expect(screen.getByText('Retirée le 31 janv.')).toBeInTheDocument()
  })

  it('does not say it while the link still works', async () => {
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: /Invitée Fictive/ }),
    )
    await screen.findByRole('button', { name: 'Renvoyer' })
    expect(screen.queryByText(/^Retirée le/)).not.toBeInTheDocument()
  })

  it('names an SMTP failure in French, with its class', async () => {
    api.emailAdminControllerSendTest.mockImplementation(() =>
      ok({ status: 'failed', to: 'admin@example.test', error: 'EAUTH 535' }),
    )
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Emails/ }))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Envoyer un email de test' }),
    )
    expect(
      await screen.findByText('Identifiant ou mot de passe SMTP refusé'),
    ).toBeInTheDocument()
    expect(screen.getByText('EAUTH 535')).toBeInTheDocument()
  })
})
