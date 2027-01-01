import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnnouncementDto } from '#/api/types.gen'
import { AnnouncementPrompt } from './AnnouncementPrompt'
import { AnnouncementScreen } from './AnnouncementScreen'

const api = vi.hoisted(() => ({
  announcementsControllerNext: vi.fn(),
  announcementsControllerView: vi.fn(),
  userKeysControllerStatus: vi.fn(),
}))
vi.mock('#/api', () => api)
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  useNavigate: () => navigate,
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

const message = (over: Partial<AnnouncementDto>): AnnouncementDto => ({
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'text',
  title: 'Les relevés changent',
  body: 'Regarde les tiens.',
  page: 'statements',
  image: null,
  installUrl: null,
  needsIos: null,
  ...over,
})
let unlocked = true
const answers = (announcement: AnnouncementDto | null) =>
  api.announcementsControllerNext.mockImplementation(() => ok({ announcement }))

/** Each its own user: a message is asked once an opening. */
let user = 0
const open = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <AnnouncementPrompt userId={`user-${++user}`} />
    </QueryClientProvider>,
  )
  return client
}
const told = () =>
  api.announcementsControllerView.mock.calls.map(([{ body }]) => body.done)

beforeEach(() => {
  vi.clearAllMocks()
  unlocked = true
  answers(message({}))
  api.announcementsControllerView.mockImplementation(() => ok(undefined, 204))
  api.userKeysControllerStatus.mockImplementation(() =>
    ok({ hasKey: true, unlocked, recoveryKey: 'none' }),
  )
})

describe('AnnouncementPrompt (#1850)', () => {
  it('shows the message, then leads where it says and is done', async () => {
    open()
    await screen.findByRole('dialog', { name: 'Les relevés changent' })
    expect(told()).toEqual([false])
    await userEvent.click(
      screen.getByRole('button', { name: 'Voir mes relevés' }),
    )
    expect(told()).toEqual([false, true])
    expect(navigate).toHaveBeenCalledWith({ to: '/import' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('« Plus tard » closes it: seen, not done, and no other behind', async () => {
    const client = open()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Plus tard' }),
    )
    answers(message({ id: '00000000-0000-4000-8000-000000000002' }))
    await client.invalidateQueries()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(told()).toEqual([false])
    expect(api.announcementsControllerNext).toHaveBeenCalledOnce()
  })

  it('leads to the code, done only once it is made', async () => {
    answers(message({ kind: 'code', title: null, body: null, page: null }))
    open()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Créer mon code' }),
    )
    expect(navigate).toHaveBeenCalledWith({ to: '/code-anti-oubli' })
    expect(told()).toEqual([false])
  })

  it('leads to « Quand je paie » to install, and never comes back', async () => {
    answers(
      message({
        kind: 'capture',
        title: null,
        body: null,
        page: null,
        needsIos: 27,
      }),
    )
    open()
    const dialog = await screen.findByRole('dialog', {
      name: /Tu paies, Capi\snote/,
    })
    expect(dialog).toHaveTextContent(/Il faut iOS\s27\./)
    expect(dialog).not.toHaveTextContent('€')
    await userEvent.click(screen.getByRole('button', { name: 'Activer' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/settings/capture',
      search: { pour: 'apple_pay' },
    })
    expect(told()).toEqual([false, true])
  })

  it('a message only to read is done with « D’accord »', async () => {
    answers(message({ page: null }))
    open()
    await userEvent.click(
      await screen.findByRole('button', { name: 'D’accord' }),
    )
    expect(told()).toEqual([false, true])
    expect(navigate).not.toHaveBeenCalled()
  })

  it('asks nothing while the data is locked', async () => {
    unlocked = false
    open()
    await waitFor(() => expect(api.userKeysControllerStatus).toHaveBeenCalled())
    await new Promise((done) => setTimeout(done, 30))
    expect(api.announcementsControllerNext).not.toHaveBeenCalled()
  })
})

describe('AnnouncementScreen', () => {
  const url = 'https://testflight.example/join/abc'
  it('draws the admin’s own picture in place of the page’s', () => {
    const image = { src: 'data:image/jpeg;base64,/9j/', width: 60, height: 90 }
    const { container } = render(
      <AnnouncementScreen
        message={message({ image })}
        surface="iphone"
        installUrl={null}
      />,
    )
    const [picture] = container.querySelectorAll('img[src^="data:"]')
    expect(picture).toHaveAttribute('src', image.src)
    expect(container.querySelector('.size-32')).toBeNull()
  })

  const app = message({ kind: 'app', title: null, body: null, page: null })

  it('gives the link of the app on an iPhone', () => {
    render(
      <AnnouncementScreen message={app} surface="iphone" installUrl={url} />,
    )
    expect(
      screen.getByRole('link', { name: 'Installer l’app' }),
    ).toHaveAttribute('href', url)
  })

  it('has it scanned on a computer, with one key', () => {
    render(
      <AnnouncementScreen message={app} surface="computer" installUrl={url} />,
    )
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button')).toHaveTextContent('Plus tard')
  })
})
