import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AdminAnnouncementDto,
  AdminAnnouncementsDto,
  AnnouncementPersonDto,
} from '#/api/types.gen'
import {
  audienceOf,
  draftOf,
  endOf,
  lengthName,
  startName,
  toSend,
  withKind,
} from './draft'
import { MessagesPage } from './MessagesPage'
import { NewMessagePage } from './NewMessagePage'

const api = vi.hoisted(() => ({
  adminAnnouncementsControllerRead: vi.fn(),
  adminAnnouncementsControllerCreate: vi.fn(),
  adminAnnouncementsControllerImage: vi.fn(),
  adminAnnouncementsControllerStop: vi.fn(),
  adminAnnouncementsControllerRemove: vi.fn(),
}))
vi.mock('#/api', () => api)
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  useNavigate: () => navigate,
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

const TODAY = '2027-01-10'
/** Invented people. */
const person = (
  id: string,
  over: Partial<AnnouncementPersonDto> = {},
): AnnouncementPersonDto => ({
  id,
  name: id,
  tester: true,
  hasCode: false,
  hasApp: false,
  away: false,
  ...over,
})
const PEOPLE = [
  person('Camille'),
  person('Noa', { hasApp: true }),
  person('Lou', { hasCode: true, tester: false }),
  person('Sacha', { away: true, hasApp: true, hasCode: true }),
]
const sent = (over: Partial<AdminAnnouncementDto>): AdminAnnouncementDto => ({
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'app',
  title: null,
  body: null,
  page: null,
  hasImage: false,
  audience: 'without_app',
  repeat: 'once',
  startsOn: '2027-01-08',
  endsOn: '2027-01-14',
  stoppedAt: null,
  seen: 1,
  people: 2,
  ...over,
})
const answer = (over: Partial<AdminAnnouncementsDto> = {}) =>
  api.adminAnnouncementsControllerRead.mockImplementation(() =>
    ok({
      today: TODAY,
      announcements: [],
      people: PEOPLE,
      installable: true,
      ...over,
    }),
  )
const show = (page: ReactNode) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {page}
    </QueryClientProvider>,
  )

beforeEach(() => {
  vi.clearAllMocks()
  answer()
  api.adminAnnouncementsControllerCreate.mockImplementation(() =>
    ok(sent({}), 201),
  )
  api.adminAnnouncementsControllerStop.mockImplementation(() =>
    ok(undefined, 204),
  )
})

describe('a message being made', () => {
  const names = (draft: Parameters<typeof audienceOf>[0]) =>
    audienceOf(draft, PEOPLE).map(({ name }) => name)

  it('never counts who already has what it offers', () => {
    expect(names(draftOf('app'))).toEqual(['Camille', 'Lou'])
    expect(names({ ...draftOf('app'), audience: 'everyone' })).toEqual([
      'Camille',
      'Lou',
    ])
    expect(names(draftOf('code'))).toEqual(['Camille', 'Noa'])
    expect(names({ ...draftOf('text'), audience: 'away' })).toEqual(['Sacha'])
  })

  it('keeps the people picked when its kind changes', () => {
    const picked = {
      ...draftOf('text'),
      audience: 'picked' as const,
      picked: ['Noa'],
    }
    expect(withKind(picked, 'code').audience).toBe('picked')
    expect(withKind(draftOf('app'), 'code').audience).toBe('without_code')
  })

  it('counts its first day in its length', () => {
    const draft = { ...draftOf('app'), startsOn: '2027-01-11' }
    expect(endOf(draft, TODAY)).toBe('2027-01-17')
    expect(startName(draft, TODAY)).toBe('Demain')
    expect(lengthName(draft, TODAY)).toBe('1 semaine')
    // Its end was chosen, then its start moved past it.
    expect(endOf({ ...draft, length: '2027-01-10' }, TODAY)).toBe('2027-01-11')
  })

  it('sends no word with a ready-made message', () => {
    const typed = { title: ' Bonjour ', body: ' ', page: 'budget' as const }
    expect(toSend({ ...draftOf('code'), ...typed }, TODAY)).toMatchObject({
      title: null,
      body: null,
      page: null,
      people: [],
    })
    expect(toSend({ ...draftOf('text'), ...typed }, TODAY)).toMatchObject({
      title: 'Bonjour',
      body: null,
      page: 'budget',
    })
  })
})

describe('NewMessagePage (#1850)', () => {
  it('sends the app to who does not have it, in one tap', async () => {
    show(<NewMessagePage />)
    await userEvent.click(
      await screen.findByRole('button', { name: /^Envoyer à 2\spersonnes$/ }),
    )
    expect(api.adminAnnouncementsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          kind: 'app',
          title: null,
          body: null,
          page: null,
          audience: 'without_app',
          people: [],
          repeat: 'once',
          startsOn: '2027-01-10',
          endsOn: '2027-01-16',
        },
      }),
    )
    await waitFor(() => expect(navigate).toHaveBeenCalled())
  })

  it('waits for a title, drawn as it is typed', async () => {
    show(<NewMessagePage />)
    await userEvent.click(
      await screen.findByRole('radio', { name: 'À écrire' }),
    )
    expect(screen.getByRole('button', { name: /^Envoyer/ })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Titre'), 'Du nouveau')
    expect(screen.getByText('Du nouveau')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Envoyer/ })).toBeEnabled()
  })

  it('cannot send the app without its link', async () => {
    answer({ installable: false })
    show(<NewMessagePage />)
    expect(await screen.findByText(/Le lien de l’app manque/)).toBeVisible()
    expect(screen.getByRole('button', { name: /^Envoyer/ })).toBeDisabled()
  })
})

describe('MessagesPage (#1850)', () => {
  it('puts each message where it stands, and stops one', async () => {
    answer({
      announcements: [
        sent({}),
        sent({
          id: '00000000-0000-4000-8000-000000000002',
          kind: 'text',
          title: 'Bientôt là',
          startsOn: '2027-01-12',
          seen: 0,
        }),
        sent({
          id: '00000000-0000-4000-8000-000000000003',
          kind: 'code',
          stoppedAt: '2027-01-09T10:00:00.000Z',
        }),
      ],
    })
    show(<MessagesPage />)
    expect(await screen.findByText('En ce moment')).toBeVisible()
    expect(screen.getByText('Prévu')).toBeVisible()
    expect(screen.getByText('Finis')).toBeVisible()
    await userEvent.click(
      screen.getByRole('button', { name: /L’app est là.*1 sur 2 l’ont vu/ }),
    )
    const panel = within(await screen.findByRole('dialog'))
    await userEvent.click(panel.getByRole('button', { name: /Arrêter/ }))
    await waitFor(() =>
      expect(api.adminAnnouncementsControllerStop).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: '00000000-0000-4000-8000-000000000001' },
        }),
      ),
    )
  })
})
