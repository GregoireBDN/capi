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
import type { AssistantReplyDto, AssistantSubjectDto } from '#/api/types.gen'
import { setSearchOpen } from '#/lib/search-open'
import { SearchPanel } from './SearchPanel'

const COURSES = '30000000-0000-4000-8000-000000000001'

const api = vi.hoisted(() => ({
  assistantControllerAsk: vi.fn(),
  transactionsControllerList: vi.fn(),
}))
vi.mock('#/api/sdk.gen', async (original) => ({
  ...(await original<object>()),
  ...api,
}))
vi.mock('./entries', async (original) => ({
  ...(await original<object>()),
  useSearchEntries: () => [
    {
      kind: 'page',
      id: '/budget',
      name: 'Budget',
      mark: null,
      target: { to: '/budget' },
    },
    {
      kind: 'category',
      id: COURSES,
      name: 'Courses',
      mark: <svg data-testid="courses-mark" />,
      target: { to: '/transactions', search: { category: COURSES } },
    },
  ],
}))

const about = { intent: 'spending', categoryId: COURSES } as AssistantSubjectDto

/** A synthetic answer: what the API gives for « Mes courses ? ». */
const answer = (rest: Partial<AssistantReplyDto> = {}): AssistantReplyDto => ({
  shape: 'figure',
  about,
  thing: { kind: 'category', id: COURSES },
  title: 'Courses',
  amountCents: 41_566,
  caption: 'dépensés en décembre',
  gauge: null,
  rows: [],
  note: null,
  link: {
    label: 'Opérations',
    page: '/transactions',
    operations: {
      month: '2026-12',
      categoryId: COURSES,
      accountId: null,
      q: null,
    },
  },
  choices: [],
  followUps: [],
  ...rest,
})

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
      ['/dashboard', '/budget', '/transactions'].map((path) =>
        createRoute({ getParentRoute: () => root, path }),
      ),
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
  vi.clearAllMocks()
  api.transactionsControllerList.mockResolvedValue({ data: { items: [] } })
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
      await panel.findByRole('button', { name: 'Et en novembre ?' }),
    )
    expect(await panel.findByText('dépensés en novembre')).toBeTruthy()
    expect(sent()[1]).toEqual({
      question: 'Et en novembre ?',
      previous: about,
    })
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
