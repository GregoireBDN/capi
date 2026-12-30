import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import type { ReactElement } from 'react'
import type { AdminUsageDto, AdminUserDto } from '#/api/types.gen'
import { BlocksPage } from './pages/BlocksPage'
import { HomePage } from './pages/HomePage'
import { TestersPage } from './pages/TestersPage'
import { TimePage } from './pages/TimePage'
import { UsagePage } from './pages/UsagePage'
import { Column } from './shell/Column'
import { refusedOnPublicEdge } from './start'

const api = vi.hoisted(() => ({
  adminUsageControllerRead: vi.fn(),
  adminUsersControllerList: vi.fn(),
  adminUsersControllerAddTester: vi.fn(),
  adminUsersControllerRemoveTester: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('#/lib/auth-context', () => ({
  useAuth: () => ({ user: { email: 'admin@example.test' } }),
}))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  useRouterState: () => '/dashboard',
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })

const TODAY = '2026-12-29'
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const on = (day: string, minutes: number) =>
  ({ day, platform: 'app', seconds: minutes * 60 }) as const

/** Invented testers: one fine, one stopped by their statement, one invited. */
const FIGURES = {
  today: TODAY,
  testers: [
    {
      id: id(2),
      name: 'Camille',
      invitedOn: '2026-12-09',
      joinedOn: '2026-12-10',
      figuresOn: '2026-12-10',
      refused: false,
      days: [on('2026-12-20', 6), on('2026-12-28', 9)],
      blocks: [],
    },
    {
      id: id(3),
      name: 'Noa',
      invitedOn: '2026-12-09',
      joinedOn: '2026-12-19',
      figuresOn: null,
      refused: false,
      days: [on('2026-12-27', 5)],
      blocks: [
        {
          day: '2026-12-27',
          block: 'statement_refused',
          screen: 'statements',
          cause: 'format_unknown',
          times: 3,
        },
      ],
    },
    {
      id: id(4),
      name: 'Sacha',
      invitedOn: TODAY,
      joinedOn: null,
      figuresOn: null,
      refused: false,
      days: [],
      blocks: [],
    },
  ],
  counts: [
    {
      week: '2026-12-28',
      kind: 'screen',
      name: 'home',
      platform: 'app',
      people: 2,
    },
  ],
} as unknown as AdminUsageDto

const user = (n: number, name: string, more: Partial<AdminUserDto> = {}) => ({
  id: id(n),
  name,
  email: `${name.toLowerCase()}@example.test`,
  role: 'user',
  you: false,
  state: 'active',
  accounts: 1,
  lastSignInAt: null,
  createdAt: '2026-12-10T10:00:00.000Z',
  invitationId: null,
  invitationExpiresAt: null,
  invitationRemovedAt: null,
  testerSince: '2026-12-09T10:00:00.000Z',
  usageRefused: false,
  ...more,
})
const USERS = [
  user(1, 'Admin', { you: true, role: 'admin', testerSince: null }),
  user(2, 'Camille'),
  user(3, 'Noa'),
  user(4, 'Sacha', { state: 'invited', accounts: null }),
  user(5, 'Voisin', { testerSince: null }),
] as AdminUserDto[]

/** The page as its route holds it: whose panel is open. */
function Testers({ first = null }: { first?: string | null }) {
  const [openId, setOpenId] = useState<string | null>(first)
  return <TestersPage openId={openId} onOpen={setOpenId} />
}

/** The page as its route holds it: the month in the address. */
function Time() {
  const [month, setMonth] = useState<string>()
  return <TimePage month={month} onMonth={setMonth} />
}

function show(page: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(<QueryClientProvider client={client}>{page}</QueryClientProvider>)
}

beforeEach(() => {
  vi.clearAllMocks()
  api.adminUsageControllerRead.mockImplementation(() => ok(FIGURES))
  api.adminUsersControllerList.mockImplementation(() => ok(USERS))
  api.adminUsersControllerAddTester.mockImplementation(() => ok({}, 204))
  api.adminUsersControllerRemoveTester.mockImplementation(() => ok({}, 204))
})

describe('the public edge (ADR 0010)', () => {
  const from = (edge?: string) =>
    new Request('https://admin.example.test/', {
      headers: edge ? { 'x-capi-edge': edge } : {},
    })

  it('refuses what comes from the internet, however it is written', () => {
    expect(refusedOnPublicEdge(from('public'))).toBe(true)
    expect(refusedOnPublicEdge(from(' Public '))).toBe(true)
  })

  it('answers the tailnet', () => {
    expect(refusedOnPublicEdge(from('tailnet'))).toBe(false)
    expect(refusedOnPublicEdge(from())).toBe(false)
  })

  it('refuses public beside another value, in any order', () => {
    expect(refusedOnPublicEdge(from('public, tailnet'))).toBe(true)
    expect(refusedOnPublicEdge(from('tailnet, public'))).toBe(true)
  })

  describe('once every site sets the header (EDGE_HEADER_REQUIRED, #1749)', () => {
    it.each([undefined, 'internet', 'tailnet, tailnet', 'tailnet, internet'])(
      'refuses the edge %j, which Caddy never names',
      (edge) => {
        expect(refusedOnPublicEdge(from(edge), true)).toBe(true)
      },
    )

    it('answers the tailnet alone', () => {
      expect(refusedOnPublicEdge(from('tailnet'), true)).toBe(false)
      expect(refusedOnPublicEdge(from(' Tailnet '), true)).toBe(false)
    })

    it('reads the setting of the server', () => {
      vi.stubEnv('EDGE_HEADER_REQUIRED', 'true')
      expect(refusedOnPublicEdge(from())).toBe(true)
      expect(refusedOnPublicEdge(from('tailnet'))).toBe(false)
      vi.unstubAllEnvs()
      expect(refusedOnPublicEdge(from())).toBe(false)
    })
  })
})

describe('Accueil', () => {
  it('says how many came, and one person missing blocks nothing', async () => {
    show(<HomePage />)
    expect(
      await screen.findByRole('button', { name: /2\s*sur 3.*cette semaine/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Ça bloque')).not.toBeInTheDocument()
  })

  it('names who is under the pointer, the page’s figures never move', async () => {
    const actor = userEvent.setup()
    show(<HomePage />)
    const figure = (await screen.findAllByText('14 min'))[0]
    const line = await screen.findByRole('listitem', {
      name: 'Noa, Relevé refusé',
    })
    await actor.hover(line)
    expect(screen.getByText('Noa', { selector: '.font-medium' })).toBeVisible()
    expect(figure).toHaveTextContent('14 min')
  })

  it('shows the week’s days, the others behind « Voir plus »', async () => {
    show(<HomePage />)
    const days = await screen.findByRole('list', {
      name: 'Temps passé par jour',
    })
    expect(within(days).getAllByRole('listitem')).toHaveLength(7)
    expect(
      screen
        .getAllByRole('link', { name: 'Voir plus' })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/dashboard/time', '/blocks'])
  })

  it('shows the time a month at a time, back to the first tester', async () => {
    const [camille, ...others] = FIGURES.testers
    const days = [on('2026-11-29', 12), ...camille.days]
    api.adminUsageControllerRead.mockImplementation(() =>
      ok({ ...FIGURES, testers: [{ ...camille, days }, ...others] }),
    )
    const actor = userEvent.setup()
    show(<Time />)
    const december = await screen.findByRole('list', {
      name: 'Temps passé en décembre',
    })
    // The days to come say nothing.
    expect(within(december).getAllByRole('listitem')).toHaveLength(29)
    expect(
      within(december).getByRole('listitem', {
        name: /^lundi 28 décembre, 9\smin, 1 testeur$/,
      }),
    ).toBeInTheDocument()
    expect(
      within(december).getByRole('listitem', {
        name: 'mardi 29 décembre, aucun passage',
      }),
    ).toBeInTheDocument()
    // 6 + 9 for one, 5 for the other.
    expect(screen.getByText('20 min')).toBeVisible()
    const [before, after] = ['Mois précédent', 'Mois suivant'].map((name) =>
      screen.getByRole('button', { name }),
    )
    expect(after).toBeDisabled()
    await actor.click(before)
    const november = screen.getByRole('list', {
      name: 'Temps passé en novembre',
    })
    // Nothing before the first visit.
    expect(within(november).getAllByRole('listitem')).toHaveLength(2)
    expect(before).toBeDisabled()
    await actor.keyboard('{ArrowRight}')
    expect(screen.getByText('Ensemble, en décembre')).toBeVisible()
  })

  it('opens the current month for one it knows nothing of', async () => {
    show(<TimePage month="2026-03" onMonth={vi.fn()} />)
    expect(await screen.findByText('Ensemble, en décembre')).toBeVisible()
  })

  it('opens how to read the figure from the gauge', async () => {
    const actor = userEvent.setup()
    show(<HomePage />)
    await actor.click(
      await screen.findByRole('button', { name: /2 sur 3.*cette semaine/ }),
    )
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('Visé : 2 sur 3')).toBeVisible()
  })

  it('asks for a first tester when there is none', async () => {
    api.adminUsageControllerRead.mockImplementation(() =>
      ok({ ...FIGURES, testers: [], counts: [] }),
    )
    show(<HomePage />)
    expect(await screen.findByText('Pas encore de testeur')).toBeInTheDocument()
  })
})

describe('the column of a computer', () => {
  it('counts the testers and the blockages, and names who to help', async () => {
    show(<Column />)
    expect(
      await screen.findByRole('link', { name: 'Testeurs 3' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Blocages 1' })).toBeVisible()
    const help = screen.getByRole('region', { name: 'À aider' })
    expect(within(help).getByRole('link', { name: /Noa/ })).toBeVisible()
    expect(within(help).getByText('Relevé refusé')).toBeVisible()
    expect(within(help).queryByText('Camille')).not.toBeInTheDocument()
  })

  it('says nothing of help when nobody is stopped', async () => {
    api.adminUsageControllerRead.mockImplementation(() =>
      ok({ ...FIGURES, testers: FIGURES.testers.slice(0, 1) }),
    )
    show(<Column />)
    expect(
      await screen.findByRole('link', { name: 'Testeurs 1' }),
    ).toBeVisible()
    expect(screen.queryByText('À aider')).not.toBeInTheDocument()
  })
})

describe('Testeurs', () => {
  const group = (name: string) => screen.findByRole('list', { name })

  it('sorts the testers by what to do for them', async () => {
    show(<Testers />)
    expect(within(await group('À aider')).getByText('Noa')).toBeVisible()
    expect(within(await group('Ça roule')).getByText('Camille')).toBeVisible()
    expect(
      within(await group('Pas encore venus')).getByText('Sacha'),
    ).toBeVisible()
    expect(
      within(await group('Pas testeurs')).getByText('Voisin'),
    ).toBeVisible()
    expect(screen.queryByText('Admin')).not.toBeInTheDocument()
  })

  it('shows a tester’s days and what stopped them, never their accounts', async () => {
    const actor = userEvent.setup()
    show(<Testers />)
    await actor.click(
      within(await group('À aider')).getByRole('button', { name: /Noa/ }),
    )
    const panel = await screen.findByRole('dialog')
    expect(
      within(panel).getByText('Relevé refusé : Format inconnu'),
    ).toBeVisible()
    expect(within(panel).getByText('En 1 jour')).toBeVisible()
    expect(within(panel).queryByText(/compte bancaire|1 compte/)).toBeNull()
    expect(within(panel).queryByText('Suspendre')).toBeNull()
    expect(
      within(panel).getByRole('button', { name: 'Supprimer le compte' }),
    ).toBeVisible()
  })

  it('shows a person’s last five days, then all of them', async () => {
    const actor = userEvent.setup()
    const [camille] = FIGURES.testers
    const days = [3, 12, 14, 18, 20, 26, 28].map((day) =>
      on(`2026-12-${String(day).padStart(2, '0')}`, 4),
    )
    api.adminUsageControllerRead.mockImplementation(() =>
      ok({ ...FIGURES, testers: [{ ...camille, days }] }),
    )
    show(<Testers first={id(2)} />)
    const panel = await screen.findByRole('dialog')
    const rows = () => within(panel).getAllByText('4 min')
    expect(rows()).toHaveLength(5)
    expect(within(panel).getByText('28 min')).toBeVisible()
    await actor.click(within(panel).getByRole('button', { name: 'Voir plus' }))
    const month = within(panel).getByRole('list', {
      name: 'Temps passé en décembre',
    })
    expect(
      within(month).getAllByRole('listitem', { name: /4\smin/ }),
    ).toHaveLength(7)
    expect(within(panel).getByText('28 min')).toBeVisible()
  })

  it('opens the panel of the person in the address', async () => {
    show(<Testers first={id(3)} />)
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('En 1 jour')).toBeVisible()
  })

  it('makes someone a tester at once', async () => {
    const actor = userEvent.setup()
    show(<Testers />)
    await actor.click(await screen.findByRole('button', { name: /Voisin/ }))
    await actor.click(await screen.findByRole('switch', { name: /Testeur/ }))
    await waitFor(() =>
      expect(api.adminUsersControllerAddTester).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: id(5) } }),
      ),
    )
  })

  it('asks before it stops counting someone: their time is deleted', async () => {
    const actor = userEvent.setup()
    show(<Testers />)
    await actor.click(
      within(await group('Ça roule')).getByRole('button', { name: /Camille/ }),
    )
    await actor.click(await screen.findByRole('switch', { name: /Testeur/ }))
    expect(api.adminUsersControllerRemoveTester).not.toHaveBeenCalled()
    await actor.click(
      await screen.findByRole('button', { name: 'Ne plus compter' }),
    )
    await waitFor(() =>
      expect(api.adminUsersControllerRemoveTester).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: id(2) } }),
      ),
    )
  })
})

describe('Usage and Blocages', () => {
  it('counts the pages on the people who can be counted, without a name', async () => {
    show(<UsagePage />)
    expect(await screen.findByText('Pages ouvertes')).toBeVisible()
    expect(screen.getAllByText('1 case = 1 testeur')).toHaveLength(2)
    expect(
      screen.getByText('comptés sans prénom.', { exact: false }),
    ).toBeVisible()
  })

  it('names one person’s blockage a lone case', async () => {
    show(<BlocksPage />)
    expect(await screen.findByText('Un seul cas')).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Relevé refusé, 1 sur \d/ }),
    ).toBeVisible()
    expect(screen.queryByText('À corriger')).not.toBeInTheDocument()
  })
})
