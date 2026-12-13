import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { AssistantJournalEntryDto } from '#/api/types.gen'
import { AssistantJournal } from './AssistantJournal'

const api = vi.hoisted(() => ({
  assistantJournalControllerList: vi.fn(),
  transactionsControllerList: vi.fn(),
}))
vi.mock('#/api', () => api)

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

const ROW = '0b6f8a52-3c1d-4e8f-9a7b-2d5c6e1f0a9b'

/** Synthetic entries only. */
const ENTRY: AssistantJournalEntryDto = {
  id: '50000000-0000-4000-8000-000000000001',
  createdAt: new Date().toISOString(),
  subject: 'transactions',
  verb: 'categorized',
  rowCount: 1,
  rowIds: [ROW],
  month: null,
  access: { kind: 'app', id: 'g', name: 'Claude', host: 'claude.ai' },
}

function renderJournal() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <AssistantJournal />
    </QueryClientProvider>,
  )
}

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  api.assistantJournalControllerList.mockImplementation(() => ok([ENTRY]))
  api.transactionsControllerList.mockImplementation(() =>
    ok({
      items: [
        {
          id: ROW,
          bookingDate: '2026-12-12',
          amountCents: -1234,
          rawLabel: 'CB BOULANGERIE FICTIVE',
          merchant: 'Boulangerie fictive',
          category: { id: 'c', name: 'Courses' },
        },
      ],
      total: 1,
    }),
  )
})
afterEach(cleanup)

describe('AssistantJournal (#1058)', () => {
  it('folds the journal, then opens the transactions an entry touched', async () => {
    const user = userEvent.setup()
    renderJournal()
    const header = await screen.findByRole('button', { name: /Journal/ })
    expect(header).toHaveAttribute('aria-expanded', 'false')
    expect(
      within(header).getByText('1 action cette semaine'),
    ).toBeInTheDocument()

    await user.click(header)
    expect(screen.getByText('Aujourd’hui')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: /1 opération classée/ }),
    )

    const touched = await screen.findByRole('list', {
      name: 'Opérations touchées',
    })
    expect(within(touched).getByText('Boulangerie fictive')).toBeInTheDocument()
    expect(api.transactionsControllerList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ ids: ROW }),
      }),
    )
  })

  it('shows nothing while no assistant ever wrote', async () => {
    api.assistantJournalControllerList.mockImplementation(() => ok([]))
    const { container } = renderJournal()
    await vi.waitFor(() =>
      expect(api.assistantJournalControllerList).toHaveBeenCalled(),
    )
    expect(container).toBeEmptyDOMElement()
  })
})
