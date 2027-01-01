import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ASSISTANT_EXAMPLES } from '@capi/shared/ask-capi'
import type { AssistantReplyDto, AssistantSubjectDto } from '#/api/types.gen'
import { setSearchOpen } from '#/lib/search-open'
import { SearchPanel } from './SearchPanel'

const COURSES = '30000000-0000-4000-8000-000000000001'

const api = vi.hoisted(() => ({
  assistantControllerAsk: vi.fn(),
  transactionsControllerList: vi.fn(),
  accessTokensControllerList: vi.fn(),
  oAuthConsentControllerGrants: vi.fn(),
  ownWordsControllerShops: vi.fn(),
  ownWordsControllerLearn: vi.fn(),
  ownWordsControllerForget: vi.fn(),
}))
vi.mock('#/api/sdk.gen', async (original) => ({
  ...(await original<object>()),
  ...api,
}))
const feedback = vi.hoisted(() => ({
  feedbackControllerSend: vi.fn(),
  receivablesControllerCreateDebt: vi.fn(),
  envelopesControllerCreate: vi.fn(),
  transactionsControllerCreateManual: vi.fn(),
  owedLinksControllerReplaceShares: vi.fn(),
}))
vi.mock('#/api', async (original) => ({
  ...(await original<object>()),
  ...feedback,
}))
const signedIn = vi.hoisted(() => ({ testerSince: null as string | null }))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({ user: signedIn }) }))
vi.mock('./entries', async (original) => ({
  ...(await original<object>()),
  useSearchEntries: () => [
    {
      kind: 'page',
      id: '/budget',
      name: 'Budget',
      mark: null,
      color: 'var(--chart-1)',
      target: { to: '/budget' },
    },
    {
      kind: 'category',
      id: COURSES,
      name: 'Courses',
      mark: <svg data-testid="courses-mark" />,
      color: 'var(--chart-2)',
      target: { to: '/transactions', search: { category: COURSES } },
    },
  ],
}))

const about = { intent: 'spending', categoryId: COURSES } as AssistantSubjectDto

/** A synthetic answer: what the API gives for « Mes courses ? ». */
const answer = (rest: Partial<AssistantReplyDto> = {}): AssistantReplyDto => ({
  shape: 'figure',
  about,
  read: { account: null, period: null, unused: [], unknown: null },
  thing: { kind: 'category', id: COURSES },
  title: 'Courses',
  amountCents: 41_566,
  words: null,
  caption: 'dépensés en décembre',
  gauge: null,
  chart: null,
  rows: [],
  note: null,
  link: {
    label: 'Opérations',
    page: '/transactions',
    period: null,
    operations: {
      month: '2026-12',
      categoryId: COURSES,
      accountId: null,
      q: null,
      refund: false,
    },
  },
  choices: [],
  followUps: [],
  draft: null,
  prepared: null,
  knownUntil: null,
  ...rest,
})

/** What only an operation, a sharing or a repayment says. */
const NO_MONEY = {
  label: null,
  date: null,
  isMoneyIn: false,
  shares: [],
  isUsualShare: false,
  transactionId: null,
  items: [],
  itemId: null,
  cadence: null,
  categoryName: null,
  beforeName: null,
  fuelShareId: null,
  carId: null,
  carName: null,
  km: null,
  habitId: null,
  billCents: null,
  contributionsCents: null,
  note: null,
}

const says = (reply: AssistantReplyDto) =>
  api.assistantControllerAsk.mockResolvedValueOnce({
    data: reply,
    response: new Response(null, { status: 200 }),
  })
const sent = () =>
  api.assistantControllerAsk.mock.calls.map(([options]) => options.body)

async function openPanel() {
  const root = createRootRoute({
    component: () => (
      <>
        <SearchPanel />
        <Outlet />
      </>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren(
      [
        '/dashboard',
        '/budget',
        '/transactions',
        '/assistants',
        '/salary',
        '/envelopes/$envelopeId',
        '/accounts/$accountId',
      ].map((path) => createRoute({ getParentRoute: () => root, path })),
    ),
    history: createMemoryHistory({ initialEntries: ['/dashboard'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  act(() => setSearchOpen(true))
  const panel = within(await screen.findByRole('dialog'))
  return { router, panel, field: panel.getByRole('combobox') }
}

beforeEach(() => {
  vi.resetAllMocks()
  api.transactionsControllerList.mockResolvedValue({ data: { items: [] } })
  signedIn.testerSince = null
})
afterEach(() => {
  act(() => setSearchOpen(false))
  cleanup()
})

describe('the assistant in the search panel (#1670)', () => {
  it('answers a question in a bubble, with its mark and its amount', async () => {
    says(answer())
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')

    const talk = within(await panel.findByRole('log'))
    expect(talk.getByText('combien en courses')).toBeTruthy()
    expect(await talk.findByText(/415,66/)).toBeTruthy()
    expect(talk.getByTestId('courses-mark')).toBeTruthy()
    expect(sent()).toEqual([{ question: 'combien en courses' }])
  })

  it('shows what can be asked before the first question, one tap away', async () => {
    says(answer())
    const { panel, field } = await openPanel()
    const mosaic = within(
      panel.getByRole('group', { name: 'Vous pouvez demander' }),
    )
    const tiles = mosaic.getAllByRole('button')
    expect(tiles.map((one) => one.getAttribute('aria-label'))).toEqual(
      ASSISTANT_EXAMPLES.map(({ question }) => question),
    )
    // A word typed gives the place to what it finds.
    await userEvent.type(field, 'budg')
    expect(
      panel.queryByRole('group', { name: 'Vous pouvez demander' }),
    ).toBeNull()
    await userEvent.clear(field)

    await userEvent.click(
      panel.getByRole('button', { name: ASSISTANT_EXAMPLES[0].question }),
    )
    expect(await panel.findByText(/415,66/)).toBeTruthy()
    expect(sent()).toEqual([{ question: ASSISTANT_EXAMPLES[0].question }])
    expect(
      panel.queryByRole('group', { name: 'Vous pouvez demander' }),
    ).toBeNull()
  })

  it('opens what is found by Entrée, and asks with the arrow', async () => {
    const { router, field } = await openPanel()
    await userEvent.type(field, 'budg{Enter}')
    expect(api.assistantControllerAsk).not.toHaveBeenCalled()
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/budget'),
    )
    expect(screen.queryByRole('dialog')).toBeNull()

    says(answer())
    act(() => setSearchOpen(true))
    await userEvent.type(await screen.findByRole('combobox'), 'budg')
    await userEvent.click(screen.getByRole('button', { name: 'Demander' }))
    expect(await screen.findByRole('log')).toBeTruthy()
    expect(sent()).toEqual([{ question: 'budg' }])
  })

  it('follows on: the next question carries what the answer was about', async () => {
    says(answer({ followUps: ['Et en novembre ?'] }))
    says(answer({ caption: 'dépensés en novembre' }))
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')
    await userEvent.click(
      await panel.findByRole('button', { name: /Et en novembre/ }),
    )
    expect(await panel.findByText('dépensés en novembre')).toBeTruthy()
    expect(sent()[1]).toEqual({
      question: 'Et en novembre ?',
      previous: about,
    })
  })

  it('saves what it prepared with its key only, once, then opens it', async () => {
    const draft = { kind: 'envelope', name: 'Japon' } as never
    says(
      answer({
        shape: 'text',
        thing: null,
        title: 'Japon',
        amountCents: null,
        draft,
        prepared: {
          kind: 'envelope',
          name: 'Japon',
          icon: 'plane',
          color: '#0284c7',
          categoryId: null,
          categoryIds: [],
          envelopeId: null,
          accountId: null,
          accountName: null,
          amountCents: 200_000,
          monthlyCents: null,
          beforeCents: null,
          dueDate: null,
          from: null,
          ...NO_MONEY,
        },
      }),
    )
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, 'une enveloppe Japon{Enter}')
    const key = await panel.findByRole('button', { name: 'Créer l’enveloppe' })
    expect(panel.getByText(/2\s000\s€/)).toBeTruthy()
    expect(feedback.envelopesControllerCreate).not.toHaveBeenCalled()

    feedback.envelopesControllerCreate.mockRejectedValueOnce(new Error('no'))
    await userEvent.click(key)
    expect((await panel.findByRole('alert')).textContent).toMatch(/réessayez/)

    feedback.envelopesControllerCreate.mockResolvedValue({
      data: { id: 'e1' },
      response: new Response(),
    })
    await userEvent.dblClick(key)
    expect(await panel.findByText('Créée')).toBeTruthy()
    expect(feedback.envelopesControllerCreate).toHaveBeenCalledTimes(2)
    expect(feedback.envelopesControllerCreate.mock.lastCall?.[0].body).toEqual({
      name: 'Japon',
      icon: 'plane',
      color: '#0284c7',
      targetCents: 200_000,
      dueDate: null,
      categoryIds: [],
    })
    await userEvent.click(
      panel.getByRole('button', { name: 'Ouvrir l’enveloppe' }),
    )
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/envelopes/e1'),
    )
  })

  it('adds and shares an operation, once even sent again', async () => {
    says(
      answer({
        shape: 'text',
        title: 'Courses',
        amountCents: null,
        draft: { kind: 'operation' } as never,
        prepared: {
          kind: 'operation',
          name: 'Courses',
          icon: null,
          color: null,
          categoryId: 'c1',
          categoryIds: [],
          envelopeId: null,
          accountId: 'a1',
          accountName: 'Compte Démo',
          amountCents: 3_100,
          monthlyCents: null,
          beforeCents: null,
          dueDate: null,
          from: null,
          ...NO_MONEY,
          date: '2025-12-19',
          shares: [{ personId: 'p1', name: 'Léa', amountCents: 1_550 }],
        },
      }),
    )
    const done = (data: unknown) => ({ data, response: new Response() })
    feedback.transactionsControllerCreateManual.mockResolvedValue(
      done({ id: 't1' }),
    )
    feedback.owedLinksControllerReplaceShares
      .mockRejectedValueOnce(new Error('no'))
      .mockResolvedValue(done([]))
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, '31 € de courses avec Léa{Enter}')
    const key = await panel.findByRole('button', { name: 'Ajouter' })
    expect(panel.getByText(/dont 15,50\s€ pour Léa/)).toBeTruthy()
    expect(feedback.transactionsControllerCreateManual).not.toHaveBeenCalled()

    await userEvent.click(key)
    expect((await panel.findByRole('alert')).textContent).toMatch(
      /pas encore partagée/,
    )
    await userEvent.click(key)
    expect(await panel.findByText('Ajoutée')).toBeTruthy()
    const bodies = feedback.transactionsControllerCreateManual.mock.calls.map(
      ([{ body }]) => body,
    )
    expect(bodies[0]).toMatchObject({
      amountCents: 3_100,
      direction: 'out',
      key: expect.stringMatching(/^.{8,100}$/) as string,
    })
    // The same key: the second one adds nothing.
    expect(bodies[1]).toEqual(bodies[0])
    expect(
      feedback.owedLinksControllerReplaceShares.mock.lastCall?.[0],
    ).toMatchObject({
      path: { id: 't1' },
      body: { shares: [{ contactId: 'p1', amountCents: 1_550 }] },
    })
    await userEvent.click(
      panel.getByRole('button', { name: 'Ouvrir Opérations' }),
    )
    await vi.waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        month: '2025-12',
        q: 'Courses',
      }),
    )
  })

  it('notes what someone paid with one key, then opens their page', async () => {
    says(
      answer({
        shape: 'text',
        title: 'Courses',
        amountCents: null,
        draft: { kind: 'debt' } as never,
        prepared: {
          kind: 'debt',
          name: 'Courses',
          icon: null,
          color: null,
          categoryId: 'c1',
          categoryIds: [],
          envelopeId: null,
          accountId: null,
          accountName: null,
          amountCents: 2_000,
          monthlyCents: null,
          beforeCents: null,
          dueDate: null,
          from: null,
          ...NO_MONEY,
          date: '2025-12-19',
          billCents: 4_000,
          shares: [{ personId: 'p1', name: 'Léa', amountCents: 2_000 }],
        },
      }),
    )
    feedback.receivablesControllerCreateDebt.mockResolvedValue({
      data: {},
      response: new Response(),
    })
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, 'Léa a payé 40 € de courses{Enter}')
    const key = await panel.findByRole('button', { name: 'Noter' })
    expect(panel.getByText('Léa a payé pour vous')).toBeTruthy()
    expect(feedback.receivablesControllerCreateDebt).not.toHaveBeenCalled()

    await userEvent.click(key)
    expect(await panel.findByText('Noté')).toBeTruthy()
    expect(
      feedback.receivablesControllerCreateDebt.mock.lastCall?.[0].body,
    ).toEqual({
      contactId: 'p1',
      billCents: 4_000,
      partCents: 2_000,
      categoryId: 'c1',
      bookingDate: '2025-12-19',
      key: expect.stringMatching(/^.{8,100}$/) as string,
    })
    await userEvent.click(
      panel.getByRole('button', { name: 'Ouvrir Remboursements' }),
    )
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/owed/p1'),
    )
  })

  it('says how far the statements go once, and opens them', async () => {
    const until = { knownUntil: '2025-12-19' }
    says(answer(until))
    says(answer({ ...until, caption: 'dépensés en novembre' }))
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')
    await panel.findByText('dépensés en décembre')
    await userEvent.type(field, 'et en novembre{Enter}')
    await panel.findByText('dépensés en novembre')

    // One key for both answers.
    await userEvent.click(panel.getByRole('button', { name: /Vos relevés/ }))
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/import'),
    )
  })

  it('strikes what it left out, and changes a word it read in two taps', async () => {
    const read: AssistantReplyDto['read'] = {
      account: null,
      period: {
        said: 'en novembre',
        others: [
          {
            name: 'Octobre',
            words: 'en octobre',
            from: '2026-10-01',
            to: '2026-10-31',
            unit: 'month',
          },
        ],
      },
      unused: ['en ligne'],
      unknown: null,
    }
    says(answer({ read, followUps: ['Et sur 6 mois ?'] }))
    says(answer({ read, caption: 'dépensés en octobre' }))
    const question = 'mes courses en ligne en novembre'
    const { panel, field } = await openPanel()
    await userEvent.type(field, `${question}{Enter}`)

    const word = await panel.findByRole('button', {
      name: 'en novembre, changer',
    })
    expect(panel.getByText('en ligne').tagName).toBe('S')
    expect(panel.queryByRole('button', { name: 'Octobre' })).toBeNull()
    await userEvent.click(word)
    // The other months take the place of what can be asked next.
    expect(panel.queryByRole('button', { name: /Et sur 6 mois/ })).toBeNull()
    await userEvent.click(panel.getByRole('button', { name: 'Octobre' }))

    expect(await panel.findByText('dépensés en octobre')).toBeTruthy()
    expect(
      panel.getByRole('button', { name: 'en octobre, changer' }),
    ).toBeTruthy()
    // In place: one question, one answer.
    expect(panel.getAllByText('en ligne')).toHaveLength(1)
    expect(sent()[1]).toEqual({
      question,
      instead: {
        period: { from: '2026-10-01', to: '2026-10-31', unit: 'month' },
      },
    })
  })

  it('starts a new conversation by its key or by ⌘K, then ⌘K closes', async () => {
    const { panel, field } = await openPanel()
    const examples = () =>
      panel.queryByRole('group', { name: 'Vous pouvez demander' })
    const again = () => userEvent.keyboard('{Meta>}k{/Meta}')
    async function askOnce() {
      says(answer())
      await userEvent.type(field, 'combien en courses{Enter}')
      await panel.findByText(/415,66/)
      expect(examples()).toBeNull()
    }

    await askOnce()
    await userEvent.click(
      panel.getByRole('button', { name: 'Nouvelle conversation' }),
    )
    expect(examples()).toBeTruthy()
    expect(document.activeElement).toBe(field)
    expect(
      panel.queryByRole('button', { name: 'Nouvelle conversation' }),
    ).toBeNull()

    await askOnce()
    await again()
    expect(examples()).toBeTruthy()
    // Nothing of the conversation left goes with the next question.
    expect(sent()).toEqual([
      { question: 'combien en courses' },
      { question: 'combien en courses' },
    ])
    await again()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sends a choice with the words already typed', async () => {
    const choices = [{ intent: 'budget' as const, label: 'Mon budget' }]
    says(
      answer({
        shape: 'choices',
        about: null,
        thing: null,
        title: 'Vous parlez de :',
        amountCents: null,
        words: null,
        caption: null,
        link: null,
        choices,
      }),
    )
    says(answer())
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'mes sous{Enter}')
    await userEvent.click(
      await panel.findByRole('button', { name: 'Mon budget' }),
    )
    await panel.findByText(/415,66/)
    expect(sent()[1]).toEqual({ question: 'mes sous', intent: 'budget' })
  })

  it('asks what was said aloud, never opens a page of that name', async () => {
    let hears = (_: string): void => undefined
    class Speech {
      static available = async () => 'available'
      static install = async () => true
      onresult: ((event: unknown) => void) | null = null
      abort = vi.fn()
      start() {
        hears = (transcript) => this.onresult?.({ results: [[{ transcript }]] })
      }
    }
    vi.stubGlobal('SpeechRecognition', Speech)
    Object.defineProperty(navigator, 'userAgentData', {
      configurable: true,
      value: { mobile: false, brands: [{ brand: 'Google Chrome' }] },
    })
    says(answer())
    const { router, panel, field } = await openPanel()
    await userEvent.click(await panel.findByRole('button', { name: 'Parler' }))
    await panel.findByRole('button', { name: 'Arrêter d’écouter' })
    act(() => hears('budget'))
    expect(panel.queryByRole('option')).toBeNull()
    await userEvent.type(field, '{Enter}')
    await panel.findByText(/415,66/)
    expect(sent()).toEqual([{ question: 'budget' }])
    expect(router.state.location.pathname).toBe('/dashboard')
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'userAgentData')
  })

  it('says how many times, and opens a shop on all its operations', async () => {
    says(
      answer({
        thing: { kind: 'shop', id: 'Biocoop' },
        title: 'Biocoop',
        words: '12 fois',
        caption: 'en 2026',
        link: null,
        rows: [
          {
            kind: 'shop',
            id: 'Picard',
            name: 'Picard',
            amountCents: 7_727,
            date: null,
          },
        ],
      }),
    )
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, 'combien de fois chez biocoop{Enter}')
    await panel.findByText('12 fois')
    expect(panel.getByText(/415,66\s€ en 2026/)).toBeTruthy()
    await userEvent.click(panel.getByRole('button', { name: /Picard/ }))
    await vi.waitFor(() =>
      expect(router.state.location.search).toMatchObject({ q: 'Picard' }),
    )
  })

  it('opens the operations the figure counts, the panel closed', async () => {
    says(answer())
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')
    await userEvent.click(
      await panel.findByRole('button', { name: /ouvrir Opérations/ }),
    )
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    )
    expect(router.state.location.search).toEqual({
      month: '2026-12',
      category: COURSES,
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('puts the month of a bar in the figure’s place (#1674)', async () => {
    says(
      answer({
        caption: 'dépensés depuis le 1er octobre',
        chart: {
          shape: 'bars',
          months: [
            { month: '2026-10', amountCents: null, partial: false },
            { month: '2026-11', amountCents: 30_000, partial: false },
            { month: '2026-12', amountCents: 11_566, partial: true },
          ],
        },
      }),
    )
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'mes courses en graphe{Enter}')
    const bars = await panel.findByRole('slider', {
      name: 'Courses, mois par mois',
    })
    expect(bars.getAttribute('aria-valuetext')).toMatch(/^Décembre 2026, 116/)
    act(() => bars.focus())
    await userEvent.keyboard('{ArrowLeft}')
    expect(panel.getByText('Novembre 2026')).toBeTruthy()
    expect(panel.getByText(/^300,00/)).toBeTruthy()
    await userEvent.keyboard('{ArrowLeft}')
    expect(bars.getAttribute('aria-valuetext')).toBe(
      'Octobre 2026, pas de relevé',
    )
    await userEvent.keyboard('{Escape}')
    expect(panel.queryByText(/^415,66/)).toBeTruthy()
  })

  it.each([
    ['of the category it is about', undefined, 'var(--chart-2)'],
    ['blue, about nothing in particular', null, 'var(--chart-1)'],
  ])('draws the chart in one colour: %s (#1724)', async (_, thing, color) => {
    says(
      answer({
        ...(thing === null && { thing }),
        chart: {
          shape: 'curve',
          months: [
            { month: '2026-11', amountCents: 30_000, partial: false },
            { month: '2026-12', amountCents: 11_566, partial: true },
          ],
        },
        rows: [
          {
            kind: 'shop',
            id: 'Démo',
            name: 'Démo',
            amountCents: 1,
            date: null,
          },
        ],
      }),
    )
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'mes courses en graphe{Enter}')
    const curve = await panel.findByRole('slider')
    expect(curve.querySelector('svg')?.getAttribute('style')).toContain(
      `color: ${color}`,
    )
    // A shop has no colour of its own: the answer's.
    const mark = panel
      .getByRole('button', { name: /^Démo/ })
      .querySelector('[data-slot=icon-disc]')
    expect(mark?.getAttribute('style')).toContain(color)
  })

  it('opens a payslip, and with a dividend the account’s page (#1713)', async () => {
    const row = (kind: 'payslip' | 'dividend', name: string) => ({
      kind,
      id: `${kind}-1`,
      name,
      amountCents: 298_500,
      date: null,
    })
    const rows = [
      row('payslip', 'Novembre'),
      row('dividend', 'ETF Monde (fictif)'),
    ]
    const link = {
      label: 'Titres',
      page: '/accounts/titres',
      operations: null,
      period: null,
    }
    for (const [name, path, search] of [
      ['Novembre', '/salary', { payslip: 'payslip-1' }],
      ['ETF Monde (fictif)', '/accounts/titres', {}],
    ] as const) {
      says(answer({ rows, link }))
      const { router, panel, field } = await openPanel()
      await userEvent.type(field, 'une question{Enter}')
      await userEvent.click(await panel.findByText(name))
      await vi.waitFor(() =>
        expect(router.state.location).toMatchObject({ pathname: path, search }),
      )
      cleanup()
    }
  })

  it('opens the bilan of the month the answer is about', async () => {
    says(
      answer({
        thing: null,
        title: 'Bilan de novembre 2026',
        link: {
          label: 'Bilan',
          page: '/budget',
          period: '2026-11',
          operations: null,
        },
      }),
    )
    const { router, panel, field } = await openPanel()
    await userEvent.type(field, 'le bilan de novembre{Enter}')
    await userEvent.click(
      await panel.findByRole('button', { name: /ouvrir Bilan/ }),
    )
    await vi.waitFor(() =>
      expect(router.state.location.search).toEqual({ month: '2026-11' }),
    )
  })

  describe('what it cannot answer goes to an assistant (#1673)', () => {
    const handOver = () =>
      answer({
        shape: 'claude',
        about: null,
        thing: null,
        title: 'Ça, c’est pour une IA comme Claude.',
        amountCents: null,
        words: null,
        caption: null,
        link: {
          label: 'Assistants',
          page: '/assistants',
          period: null,
          operations: null,
        },
      })
    const connected = (...names: string[]) => {
      const response = new Response(null, { status: 200 })
      api.oAuthConsentControllerGrants.mockResolvedValue({ data: [], response })
      api.accessTokensControllerList.mockResolvedValue({
        response,
        data: names.map((name) => ({
          id: name,
          name,
          scope: 'read',
          createdAt: '2026-10-01T08:00:00.000Z',
          expiresAt: '2099-01-01T08:00:00.000Z',
          lastUsedAt: null,
          expired: false,
          skillVersion: null,
        })),
      })
    }

    it('opens Claude with the question typed, sent by the user', async () => {
      connected('Claude sur Mac')
      says(handOver())
      const { panel, field } = await openPanel()
      await userEvent.type(field, 'je mange trop cher ?{Enter}')
      const key = await panel.findByRole('link', { name: 'Ouvrir Claude' })
      expect(key.getAttribute('href')).toBe(
        'https://claude.ai/new?q=je%20mange%20trop%20cher%20%3F%20Regarde%20dans%20Capi.',
      )
      expect(key.getAttribute('target')).toBe('_blank')
    })

    it('goes where one is connected when none is', async () => {
      connected()
      says(handOver())
      const { router, panel, field } = await openPanel()
      await userEvent.type(field, 'je mange trop cher ?{Enter}')
      await userEvent.click(
        await panel.findByRole('button', { name: 'Brancher Claude' }),
      )
      await vi.waitFor(() =>
        expect(router.state.location.pathname).toBe('/assistants'),
      )
      expect(panel.queryByRole('link', { name: /Ouvrir/ })).toBeNull()
    })
  })

  it('offers to ask again when no answer came', async () => {
    api.assistantControllerAsk.mockRejectedValueOnce(new Error('offline'))
    says(answer())
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')
    await userEvent.click(
      await panel.findByRole('button', { name: 'Réessayer' }),
    )
    expect(await panel.findByText(/415,66/)).toBeTruthy()
    expect(panel.getAllByText('combien en courses')).toHaveLength(1)
  })
})

describe('an answer beside the point (#1715)', () => {
  const missed = { name: 'Ça répond à côté' }

  it('is not for someone who is no tester', async () => {
    says(answer())
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')
    await panel.findByText('dépensés en décembre')
    expect(panel.queryByRole('button', missed)).toBeNull()
  })

  it('sends the question a tester read, never the answer', async () => {
    signedIn.testerSince = '2026-12-29T09:00:00.000Z'
    feedback.feedbackControllerSend.mockResolvedValue({ data: undefined })
    says(answer())
    const { panel, field } = await openPanel()
    await userEvent.type(field, 'combien en courses{Enter}')
    await userEvent.click(await panel.findByRole('button', missed))

    const question = panel.getByRole('textbox', { name: 'La question' })
    expect(question).toHaveValue('combien en courses')
    await userEvent.type(question, ' en ligne')
    await userEvent.type(
      panel.getByRole('textbox', { name: 'La bonne réponse' }),
      'Sans les magasins',
    )
    expect(feedback.feedbackControllerSend).not.toHaveBeenCalled()

    await userEvent.click(panel.getByRole('button', { name: 'Envoyer' }))
    // Back in the conversation, as it was.
    expect(await panel.findByText('dépensés en décembre')).toBeVisible()
    const [[{ body }]] = feedback.feedbackControllerSend.mock.calls
    expect(body).toMatchObject({
      kind: 'answer',
      text: 'combien en courses en ligne\n\nAttendu : Sans les magasins',
    })
    expect(body.picture).toBeUndefined()
    expect(body.screen).toBeUndefined()
  })
})

describe('a word of the user’s own (#1712)', () => {
  const question = 'combien pour la bouffe'
  const lost = answer({
    shape: 'text',
    title: 'Rien en décembre pour « Bouffe ».',
    amountCents: null,
    caption: null,
    read: { account: null, period: null, unused: [], unknown: 'la bouffe' },
  })
  const word = { id: 'w', word: 'la bouffe', kind: 'category', name: 'Courses' }
  const learn = { name: 'Dire ce que c’est' }

  beforeEach(() => {
    const ok = (data?: unknown) => ({
      data,
      response: new Response(null, { status: 200 }),
    })
    api.ownWordsControllerShops.mockResolvedValue(ok({ names: ['Biocoop'] }))
    api.ownWordsControllerLearn.mockResolvedValue(ok(word))
    api.ownWordsControllerForget.mockResolvedValue(ok())
  })

  it('is explained once, and the question asked again in its place', async () => {
    says(lost)
    says(answer())
    says(lost)
    const { panel, field } = await openPanel()
    await userEvent.type(field, `${question}{Enter}`)
    await userEvent.click(await panel.findByRole('button', learn))

    const list = within(panel.getByRole('listbox'))
    expect(await list.findByRole('option', { name: 'Biocoop' })).toBeTruthy()
    // A page of Capi is not what a word means.
    expect(list.queryByRole('option', { name: 'Budget' })).toBeNull()
    await userEvent.type(panel.getByLabelText('Chercher'), 'cours')
    await userEvent.click(list.getByRole('option', { name: 'Courses' }))

    expect(await panel.findByText(/415,66/)).toBeTruthy()
    expect(panel.getByRole('status').textContent).toContain('Retenu')
    expect(api.ownWordsControllerLearn.mock.calls[0][0].body).toEqual({
      word: 'la bouffe',
      kind: 'category',
      id: COURSES,
    })
    expect(sent()).toEqual([{ question }, { question }])
    expect(panel.getAllByText(question)).toHaveLength(1)

    await userEvent.click(panel.getByRole('button', { name: 'Annuler' }))
    expect(await panel.findByRole('button', learn)).toBeTruthy()
    expect(api.ownWordsControllerForget.mock.calls[0][0].path).toEqual({
      id: 'w',
    })
    expect(panel.queryByRole('status')).toBeNull()
  })

  it('leaves the conversation as it was on the way back', async () => {
    says(lost)
    const { panel, field } = await openPanel()
    await userEvent.type(field, `${question}{Enter}`)
    await userEvent.click(await panel.findByRole('button', learn))
    await userEvent.click(panel.getByRole('button', { name: 'Retour' }))
    expect(panel.getByText(question)).toBeTruthy()
    expect(api.ownWordsControllerLearn).not.toHaveBeenCalled()
  })
})
