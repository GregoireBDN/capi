import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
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
import type { MessageStep } from '../paths'
import { NewMessagePage } from './NewMessagePage'
import { stepBefore } from './steps'

const api = vi.hoisted(() => ({
  adminAnnouncementsControllerRead: vi.fn(),
  adminAnnouncementsControllerCreate: vi.fn(),
  adminAnnouncementsControllerImage: vi.fn(),
  adminAnnouncementsControllerStop: vi.fn(),
  adminAnnouncementsControllerRemove: vi.fn(),
  adminAnnouncementsControllerSwitchCaptureInvite: vi.fn(),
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
      captureInvite: true,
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
    const typed = {
      title: ' Bonjour ',
      body: ' ',
      page: 'budget' as const,
      image: picture,
    }
    expect(toSend({ ...draftOf('code'), ...typed }, TODAY)).toMatchObject({
      title: null,
      body: null,
      page: null,
      image: null,
      people: [],
    })
    expect(toSend({ ...draftOf('text'), ...typed }, TODAY)).toMatchObject({
      title: 'Bonjour',
      body: null,
      page: 'budget',
    })
  })
})

const picture = { src: 'data:image/jpeg;base64,/9j/', width: 60, height: 90 }
const imageOf = vi.hoisted(() => vi.fn())
vi.mock('./image', () => ({ imageOf }))

/** Its address, as the route holds it. */
function NewMessage() {
  const [step, setStep] = useState<MessageStep>('what')
  return <NewMessagePage step={step} onStep={setStep} />
}
const tap = async (name: string | RegExp, role = 'button') =>
  userEvent.click(await screen.findByRole(role, { name }))

describe('NewMessagePage (#1850)', () => {
  it('sends the app to who does not have it, in three taps', async () => {
    show(<NewMessage />)
    await tap('L’app est là')
    expect(
      screen.getByRole('radio', { name: /Ceux qui n’ont pas l’app/ }),
    ).toBeChecked()
    await tap('Suivant')
    await tap(/^Envoyer à 2\spersonnes$/)
    expect(api.adminAnnouncementsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          kind: 'app',
          title: null,
          body: null,
          page: null,
          image: null,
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

  it('sends words and a picture of the admin’s, drawn as they come', async () => {
    imageOf.mockResolvedValue(picture)
    show(<NewMessage />)
    await tap('Mon message')
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Titre' }),
      'Du nouveau',
    )
    expect(screen.getByText('Du nouveau')).toBeInTheDocument()
    await userEvent.upload(
      screen.getByLabelText('Ajouter une image'),
      new File(['x'], 'budget.png', { type: 'image/png' }),
    )
    await screen.findByLabelText('Changer l’image')
    await tap('Suivant')
    await tap(/Je choisis/, 'radio')
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
    await tap(/Noa/, 'checkbox')
    await tap('Suivant')
    await tap('Chaque jour', 'radio')
    await tap(/^Envoyer à 1\spersonne$/)
    expect(api.adminAnnouncementsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          title: 'Du nouveau',
          image: picture.src,
          people: ['Noa'],
          repeat: 'daily',
        }) as unknown,
      }),
    )
  })

  it('goes back to a question gone by, what was set kept', async () => {
    show(<NewMessage />)
    await tap('Le code')
    await tap(/Tout le monde/, 'radio')
    await tap('Suivant')
    await tap('Personnes')
    expect(screen.getByRole('radio', { name: /Tout le monde/ })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Quand' })).toBeDisabled()
  })

  it('says a file that is no picture', async () => {
    imageOf.mockRejectedValue(new Error('decode'))
    show(<NewMessage />)
    await tap('Mon message')
    await userEvent.upload(
      screen.getByLabelText('Ajouter une image'),
      new File(['x'], 'budget.png', { type: 'image/png' }),
    )
    await waitFor(() => expect(imageOf).toHaveBeenCalled())
    expect(screen.getByLabelText('Ajouter une image')).toBeInTheDocument()
  })

  it('cannot send the app without its link', async () => {
    answer({ installable: false })
    show(<NewMessage />)
    expect(await screen.findByText(/Le lien de l’app manque/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'L’app est là' })).toBeDisabled()
  })
})

describe('the way back (#1850)', () => {
  it('goes one question back, the words only for a written message', () => {
    expect(stepBefore('what', 'text')).toBeNull()
    expect(stepBefore('who', 'text')).toBe('words')
    expect(stepBefore('who', 'code')).toBe('what')
    expect(stepBefore('when', 'code')).toBe('who')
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

  it('stops what comes by itself with one switch (#1866)', async () => {
    answer()
    api.adminAnnouncementsControllerSwitchCaptureInvite.mockImplementation(() =>
      ok(undefined, 204),
    )
    show(<MessagesPage />)
    const invite = await screen.findByRole('switch', {
      name: /Saisie automatique/,
    })
    expect(invite).toBeChecked()
    answer({ captureInvite: false })
    await userEvent.click(invite)
    expect(
      api.adminAnnouncementsControllerSwitchCaptureInvite,
    ).toHaveBeenCalledWith(expect.objectContaining({ body: { on: false } }))
    await waitFor(() => expect(invite).not.toBeChecked())
  })
})
