import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactDto, UpdateContactDto } from '#/api/types.gen'
import { fail, ok, renderWithClient } from '#/components/import/test-fixtures'
import { ContactsSettings } from './ContactsSettings'

const api = vi.hoisted(() => ({
  contactsControllerList: vi.fn(),
  contactsControllerUpdate: vi.fn(),
  contactsControllerRemove: vi.fn(),
  contactsControllerCreate: vi.fn(),
  contactPhotosControllerGet: vi.fn(),
  contactPhotosControllerSet: vi.fn(),
  contactPhotosControllerRemove: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    children,
    ...props
  }: {
    to: string
    params: Record<string, string>
    children: ReactNode
  }) => (
    <a href={to.replace('$contactId', params.contactId)} {...props}>
      {children}
    </a>
  ),
}))

const SAM = 'a0000000-0000-4000-8000-000000000001'
const DOMINIQUE = 'a0000000-0000-4000-8000-000000000002'

/** Synthetic contacts: Sam has a history (owes 30 €), Dominique none. */
const contact = (id: string, name: string, owedToMeCents = 0): ContactDto => ({
  id,
  name,
  matchLabels: [],
  repaymentDay: null,
  archivedAt: null,
  owedToMeCents,
  iOweCents: 0,
  alwaysPayAhead: false,
  usualShareBps: 5_000,
  photoAt: null,
  link: null,
})

let contacts: ContactDto[]

/** What is shared with Sam, as `usual-share` hands it in. */
const SharedMarks = ({ contactId }: { contactId: string }) =>
  contactId === SAM ? <>Courses</> : null

function archivedGroup() {
  return screen.queryByRole('region', { name: 'Archivés' })
}

async function open(name: RegExp) {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name }))
  await screen.findByRole('dialog')
  return user
}

describe('ContactsSettings (#359, #440)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    contacts = [contact(SAM, 'Sam', 3_000), contact(DOMINIQUE, 'Dominique')]
    api.contactsControllerList.mockImplementation(() =>
      Promise.resolve(ok(contacts)),
    )
    api.contactsControllerUpdate.mockImplementation(
      ({ path, body }: { path: { id: string }; body: UpdateContactDto }) => {
        contacts = contacts.map((c) =>
          c.id === path.id && body.archived !== undefined
            ? {
                ...c,
                archivedAt: body.archived ? '2026-11-20T10:00:00.000Z' : null,
              }
            : c,
        )
        return Promise.resolve(ok(contacts.find((c) => c.id === path.id)))
      },
    )
    api.contactsControllerRemove.mockImplementation(
      ({ path }: { path: { id: string } }) => {
        if (path.id === SAM) {
          return Promise.resolve(
            fail(409, 'This contact has a history: archive it instead'),
          )
        }
        contacts = contacts.filter((c) => c.id !== path.id)
        return Promise.resolve(ok(undefined))
      },
    )
  })

  it('lists every contact, archived ones included, the archived apart', async () => {
    contacts = [
      contact(SAM, 'Sam', 3_000),
      {
        ...contact(DOMINIQUE, 'Dominique'),
        archivedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    renderWithClient(<ContactsSettings SharedMarks={SharedMarks} />)
    await screen.findByRole('button', { name: /Modifier Sam/ })
    expect(api.contactsControllerList).toHaveBeenCalledWith(
      expect.objectContaining({ query: { archived: true } }),
    )
    const archived = archivedGroup()!
    expect(
      within(archived).getByRole('button', { name: /Modifier Dominique/ }),
    ).toBeInTheDocument()
    expect(
      within(archived).queryByRole('button', { name: /Modifier Sam/ }),
    ).not.toBeInTheDocument()
  })

  it('shows each contact’s settings in their card, never an amount (#1783)', async () => {
    contacts = [
      {
        ...contact(SAM, 'Sam', 28_757),
        iOweCents: 25_000,
        matchLabels: ['SAM MARTIN', 'MARTIN S'],
        link: { state: 'linked', email: null, userName: 'Sam' },
      },
      contact(DOMINIQUE, 'Dominique'),
    ]
    renderWithClient(<ContactsSettings SharedMarks={SharedMarks} />)
    const [sam, dominique] = within(
      await screen.findByRole('list', { name: 'Contacts' }),
    ).getAllByRole('listitem')
    expect(within(sam).getByText('Relié')).toBeInTheDocument()
    expect(within(sam).getByText('2 mots')).toBeInTheDocument()
    expect(within(dominique).getByText('Aucun')).toBeInTheDocument()
    expect(
      within(dominique).getByRole('button', {
        name: 'Relier Dominique à son compte Capi',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/€|vous doit|Libellés/)).not.toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(
      within(dominique).getByRole('switch', { name: 'Régler d’avance' }),
    )
    await waitFor(() =>
      expect(api.contactsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: DOMINIQUE },
          body: { alwaysPayAhead: true },
        }),
      ),
    )
  })

  it('keeps a contact with a history when « Supprimer » is refused, and archives them', async () => {
    renderWithClient(<ContactsSettings SharedMarks={SharedMarks} />)
    const user = await open(/Modifier Sam/)

    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Ce contact a servi : archivez-le plutôt',
      ),
    )
    expect(api.contactsControllerRemove).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: SAM } }),
    )
    expect(toast.success).not.toHaveBeenCalled()
    // Still there, the editor still open.
    expect(screen.getByRole('dialog', { name: 'Sam' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Archiver' }))
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Contact archivé'),
    )
    expect(api.contactsControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: SAM }, body: { archived: true } }),
    )
    // Listed again, now among the archived.
    await waitFor(() => expect(archivedGroup()).not.toBeNull())
    const archived = archivedGroup()!
    expect(
      within(archived).getByRole('button', { name: /Modifier Sam/ }),
    ).toBeInTheDocument()
  })

  it('saves the bank words of the list and clears the old day (#1245)', async () => {
    contacts = [
      { ...contact(SAM, 'Sam'), matchLabels: ['SAM'], repaymentDay: 5 },
    ]
    api.contactsControllerUpdate.mockImplementation(() =>
      Promise.resolve(ok(contacts[0])),
    )
    renderWithClient(<ContactsSettings SharedMarks={SharedMarks} />)
    const user = await open(/Modifier Sam/)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ajouter un mot' }))
    const add = screen.getByRole('textbox', {
      name: 'Ajouter un mot de ses virements',
    })
    await user.type(add, 'S MARTIN{Enter}DUPONT, ')
    expect(screen.getByText('S MARTIN')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retirer SAM' }))
    await user.click(screen.getByRole('button', { name: 'Ajouter un mot' }))
    await user.type(
      screen.getByRole('textbox', { name: 'Ajouter un mot de ses virements' }),
      'LEA',
    )
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.contactsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: SAM },
          body: {
            name: 'Sam',
            matchLabels: ['S MARTIN', 'DUPONT', 'LEA'],
            repaymentDay: null,
          },
        }),
      ),
    )
  })

  it('deletes a contact never used', async () => {
    renderWithClient(<ContactsSettings SharedMarks={SharedMarks} />)
    const user = await open(/Modifier Dominique/)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Contact supprimé'),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Modifier Dominique/ }),
      ).not.toBeInTheDocument(),
    )
    expect(
      screen.getByRole('button', { name: /Modifier Sam/ }),
    ).toBeInTheDocument()
    expect(api.contactsControllerUpdate).not.toHaveBeenCalled()
  })

  it('shows a contact’s photo and removes it on « Enregistrer » (#1227)', async () => {
    const photo = 'data:image/jpeg;base64,/9j/AAAA'
    contacts = [{ ...contact(SAM, 'Sam'), photoAt: '2026-12-20T08:00:00.000Z' }]
    api.contactPhotosControllerGet.mockResolvedValue(ok({ image: photo }))
    api.contactPhotosControllerRemove.mockResolvedValue(ok(undefined))
    const { container } = renderWithClient(
      <ContactsSettings SharedMarks={SharedMarks} />,
    )
    await waitFor(() =>
      expect(container.querySelector(`img[src="${photo}"]`)).not.toBeNull(),
    )
    const user = await open(/Modifier Sam/)
    await user.click(
      await screen.findByRole('button', { name: 'Retirer la photo' }),
    )
    expect(screen.getByLabelText('Ajouter une photo')).toBeInTheDocument()
    expect(api.contactPhotosControllerRemove).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.contactPhotosControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: SAM } }),
      ),
    )
    expect(api.contactPhotosControllerSet).not.toHaveBeenCalled()
  })
})
