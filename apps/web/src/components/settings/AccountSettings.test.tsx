import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { UserDto } from '#/api/types.gen'
import { AccountSettings } from './AccountSettings'

const api = vi.hoisted(() => ({
  profileControllerUpdate: vi.fn(),
  userPhotoControllerGet: vi.fn(),
  userPhotoControllerSet: vi.fn(),
  userPhotoControllerRemove: vi.fn(),
  oidcControllerPhoto: vi.fn(),
  oidcControllerTakePhoto: vi.fn(),
}))
const auth = vi.hoisted(() => ({
  refresh: vi.fn(),
  user: { id: '00000000-0000-4000-8000-000000000001' },
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('#/lib/auth-context', () => ({ useAuth: () => auth }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

/** Synthetic owner only. */
const USER = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Owner Test',
  email: 'owner@example.test',
  theme: 'auto',
  emailVerifiedAt: '2026-01-01T00:00:00.000Z',
  createdAt: '2026-03-15T10:00:00.000Z',
  updatedAt: '2026-03-15T10:00:00.000Z',
} as UserDto

const ok = () =>
  Promise.resolve({ data: USER, response: new Response(null, { status: 200 }) })

/** A synthetic picture: the bytes are never decoded here. */
const PHOTO = 'data:image/jpeg;base64,/9j/AAAA'

const photo = (image: string | null) =>
  Promise.resolve({
    data: { image },
    response: new Response(null, { status: 200 }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  api.profileControllerUpdate.mockImplementation(ok)
  api.userPhotoControllerGet.mockImplementation(() => photo(null))
  api.userPhotoControllerRemove.mockImplementation(() => photo(null))
})

function renderAccount(user: UserDto = USER) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AccountSettings user={user} />
    </QueryClientProvider>,
  )
  return screen.getByRole('textbox', { name: 'Nom' })
}

/** The email's element, whose text is split after its `@`. */
function emailText() {
  return screen.getByText(
    (_, element) =>
      element?.tagName === 'SPAN' &&
      element.textContent === 'owner@example.test' &&
      element.parentElement?.textContent !== 'owner@example.test',
  )
}

describe('AccountSettings', () => {
  it('offers to add a photo while the account has none (#1580)', async () => {
    renderAccount()

    expect(await screen.findByLabelText('Ajouter une photo')).toHaveAttribute(
      'type',
      'file',
    )
    expect(
      screen.queryByRole('button', { name: 'Retirer la photo' }),
    ).toBeNull()
  })

  it('shows the photo and removes it at once (#1580)', async () => {
    api.userPhotoControllerGet.mockImplementation(() => photo(PHOTO))
    renderAccount()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Retirer la photo' }),
    )

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Photo retirée'),
    )
    expect(api.userPhotoControllerRemove).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Ajouter une photo')).toBeInTheDocument()
  })

  it('offers Google’s photo only where the server knows Google (#1580)', () => {
    renderAccount()
    expect(screen.queryByRole('button', { name: 'Photo Google' })).toBeNull()
  })

  it('says so when Google gave no photo, and reads the mark once', async () => {
    const onRead = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AccountSettings
          user={USER}
          google
          photoOutcome="erreur"
          onPhotoOutcomeRead={onRead}
        />
      </QueryClientProvider>,
    )

    expect(
      screen.getByRole('button', { name: 'Photo Google' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Google n’a pas donné de photo'),
    )
    expect(onRead).toHaveBeenCalledTimes(1)
    expect(api.oidcControllerTakePhoto).not.toHaveBeenCalled()
  })

  it('gives the admin account no photo (#704)', () => {
    renderAccount({ ...USER, role: 'admin' })

    expect(screen.queryByLabelText('Ajouter une photo')).toBeNull()
  })

  it('shows the email as text, with no identity card or disabled field', () => {
    renderAccount()

    expect(emailText()).toHaveTextContent(/^owner@example\.test$/)
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.queryByText(/Email vérifié/)).not.toBeInTheDocument()
    expect(
      screen.getByText('Membre depuis le 15 mars 2026.'),
    ).toBeInTheDocument()
  })

  it('lets the email wrap after its @ only, each part cut with …', () => {
    renderAccount()

    // #325: `break-all` broke it anywhere (« …@finan / ces.test »).
    const email = emailText()
    const parts = [...email.querySelectorAll(':scope > span')]
    expect(parts.map((part) => part.textContent)).toEqual([
      'owner@',
      'example.test',
    ])
    for (const part of parts) expect(part).toHaveClass('truncate')
    expect(parts[1].previousSibling?.nodeName).toBe('WBR')
    expect(email.className).not.toMatch(/break-all/)
  })

  it('saves the name when the field is left, with « Annuler »', async () => {
    const user = userEvent.setup()
    const name = renderAccount()

    await user.clear(name)
    await user.type(name, '  New Name ')
    await user.tab()

    await waitFor(() =>
      expect(api.profileControllerUpdate).toHaveBeenCalledWith({
        body: { name: 'New Name' },
        throwOnError: false,
      }),
    )
    expect(auth.refresh).toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith(
      'Nom enregistré',
      expect.objectContaining({
        action: expect.objectContaining({ label: 'Annuler' }),
      }),
    )

    // « Annuler » puts the previous name back.
    toast.success.mock.calls[0][1].action.onClick()
    await waitFor(() =>
      expect(api.profileControllerUpdate).toHaveBeenLastCalledWith({
        body: { name: 'Owner Test' },
        throwOnError: false,
      }),
    )
  })

  it('saves on Enter', async () => {
    const user = userEvent.setup()
    const name = renderAccount()

    await user.clear(name)
    await user.type(name, 'New Name{Enter}')

    await waitFor(() =>
      expect(api.profileControllerUpdate).toHaveBeenCalledTimes(1),
    )
  })

  it('saves nothing when the name is unchanged', async () => {
    const user = userEvent.setup()
    renderAccount()

    await user.click(screen.getByRole('textbox', { name: 'Nom' }))
    await user.tab()

    expect(api.profileControllerUpdate).not.toHaveBeenCalled()
  })

  it('refuses an empty name', async () => {
    const user = userEvent.setup()
    const name = renderAccount()

    await user.clear(name)
    await user.tab()

    expect(screen.getByRole('alert')).toHaveTextContent('Le nom est requis')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(api.profileControllerUpdate).not.toHaveBeenCalled()
  })

  it('puts the name back when saving fails', async () => {
    api.profileControllerUpdate.mockImplementation(() =>
      Promise.resolve({
        error: {},
        response: new Response(null, { status: 500 }),
      }),
    )
    const user = userEvent.setup()
    const name = renderAccount()

    await user.clear(name)
    await user.type(name, 'New Name')
    await user.tab()

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Impossible d’enregistrer le nom',
      ),
    )
    expect(name).toHaveValue('Owner Test')
  })

  it('ends with « Supprimer le compte », to the deletion steps (#786)', () => {
    renderAccount()
    expect(
      screen.getByRole('link', { name: /Supprimer le compte/ }),
    ).toHaveAttribute('href', '/settings/danger')
  })

  it('offers no deletion to the admin account', () => {
    renderAccount({ ...USER, role: 'admin' })
    expect(
      screen.queryByRole('link', { name: /Supprimer le compte/ }),
    ).toBeNull()
  })
})
