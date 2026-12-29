import { QueryClient } from '@tanstack/react-query'
import type { InfiniteData } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CategoryDto,
  TransactionDto,
  TransactionListDto,
} from '#/api/types.gen'

const api = vi.hoisted(() => ({
  transactionsControllerBulkUpdate: vi.fn(),
  transactionsControllerUpdate: vi.fn(),
  transactionsControllerSplit: vi.fn(),
}))
const shown = vi.hoisted(() => ({
  toast: vi.fn(),
  toastFailed: vi.fn(),
}))
const client: { current?: QueryClient } = vi.hoisted(() => ({}))

vi.mock('#/api', () => api)
vi.mock('#/ui/Toast', () => shown)
vi.mock('#/lib/haptics', () => ({
  haptic: { done: vi.fn(), key: vi.fn(), refused: vi.fn() },
}))
vi.mock('#/lib/queries', () => ({
  get queryClient() {
    return client.current
  },
  dataOf: async (request: Promise<{ data: unknown }>) => (await request).data,
  refreshAll: () => Promise.resolve(),
}))

const { changeSelection, keyChange } = await import('./bulk')

type Lists = InfiniteData<TransactionListDto>
const ALL = ['transactions', 'list', {}, 'date_desc']
const REVIEW = ['transactions', 'list', { needsReview: true }, 'date_desc']

/** A synthetic operation: only what a bulk change reads. */
const row = (id: string, over: Partial<TransactionDto> = {}) =>
  ({
    id,
    categoryId: null,
    category: null,
    ruleId: null,
    kind: 'expense',
    needsReview: false,
    isOneOff: false,
    note: null,
    counterpartAccountId: null,
    counterpartAccountName: null,
    splits: [],
    ...over,
  }) as TransactionDto

const groceries = {
  id: 'c-groceries',
  slug: 'groceries',
  name: 'Courses',
  color: null,
  icon: null,
  kind: 'expense',
} as CategoryDto
const salary = { ...groceries, id: 'c-salary', name: 'Salaire', kind: 'income' }
const categories = [groceries, salary] as CategoryDto[]

function seed(key: unknown[], items: TransactionDto[]) {
  client.current!.setQueryData<Lists>(key, {
    pageParams: [1],
    pages: [{ items, total: items.length, page: 1, limit: 50 }],
  })
}
const read = (key: unknown[]) =>
  client.current!.getQueryData<Lists>(key)!.pages[0].items
const sent = () =>
  api.transactionsControllerBulkUpdate.mock.calls.map(
    ([options]) => options.body,
  )
/** Taps the last toast's « Annuler » and waits for its requests. */
async function undo() {
  shown.toast.mock.lastCall![0].action.run()
  await vi.waitFor(() =>
    expect(
      sent().length + api.transactionsControllerUpdate.mock.calls.length,
    ).toBeGreaterThan(1),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  client.current = new QueryClient()
  api.transactionsControllerBulkUpdate.mockResolvedValue({ data: {} })
  api.transactionsControllerUpdate.mockResolvedValue({ data: {} })
  api.transactionsControllerSplit.mockResolvedValue({ data: {} })
})

describe('the four keys of a selection (#1510)', () => {
  it('« Catégorie » files every ticked operation, and « Annuler » undoes it', async () => {
    const ticked = [
      row('a', { needsReview: true }),
      row('b', { kind: 'income', categoryId: salary.id, ruleId: 'r1' }),
    ]
    seed(ALL, [...ticked, row('c')])
    const changes = keyChange('category', ticked, { categoryId: groceries.id })!
    const done = await changeSelection(ticked, changes, {
      categories,
      reviewing: false,
    })

    expect(done).toBe(true)
    expect(sent()).toEqual([{ ids: ['a', 'b'], categoryId: groceries.id }])
    expect(read(ALL).map((item) => item.categoryId)).toEqual([
      groceries.id,
      groceries.id,
      null,
    ])
    // A category gives its kind (#368) and takes out of « À revoir ».
    expect(read(ALL)[1].kind).toBe('expense')
    expect(read(ALL)[0].needsReview).toBe(false)
    expect(shown.toast.mock.lastCall![0].text).toBe(
      '2 opérations classées dans Courses',
    )

    await undo()
    expect(read(ALL).slice(0, 2)).toEqual(ticked)
    // Each as it was: the second one back under its rule.
    expect(api.transactionsControllerUpdate.mock.calls).toHaveLength(2)
    expect(
      api.transactionsControllerUpdate.mock.calls.map(
        ([options]) => options.body.ruleId,
      ),
    ).toEqual([undefined, 'r1'])
  })

  it('« Catégorie » does nothing before a category is chosen', () => {
    expect(keyChange('category', [row('a')])).toBeNull()
  })

  it('« Type » changes every ticked operation', async () => {
    const ticked = [row('a'), row('b')]
    seed(ALL, ticked)
    const changes = keyChange('kind', ticked, { kind: 'income' })!
    await changeSelection(ticked, changes, { categories, reviewing: false })

    expect(sent()).toEqual([{ ids: ['a', 'b'], kind: 'income' }])
    expect(read(ALL).map((item) => item.kind)).toEqual(['income', 'income'])

    await undo()
    expect(sent()[1]).toMatchObject({ ids: ['a', 'b'], kind: 'expense' })
  })

  it('« Type » cannot act when a ticked operation has a category (#368)', () => {
    const ticked = [row('a'), row('b', { categoryId: groceries.id })]
    expect(keyChange('kind', ticked, { kind: 'income' })).toBeNull()
  })

  it('« Exceptionnelle » marks every ticked operation, or unmarks when all are', async () => {
    const mixed = [row('a', { isOneOff: true }), row('b')]
    seed(ALL, mixed)
    const mark = keyChange('oneOff', mixed)!
    expect(mark).toEqual({ isOneOff: true })
    await changeSelection(mixed, mark, { categories, reviewing: false })

    expect(sent()).toEqual([{ ids: ['a', 'b'], isOneOff: true }])
    expect(read(ALL).map((item) => item.isOneOff)).toEqual([true, true])
    expect(keyChange('oneOff', read(ALL))).toEqual({ isOneOff: false })

    await undo()
    expect(read(ALL)).toEqual(mixed)
  })

  it('« Revue » validates every ticked operation, out of « À revoir » at once', async () => {
    const ticked = [
      row('a', { needsReview: true, categoryId: groceries.id }),
      row('b', { needsReview: true, categoryId: groceries.id }),
    ]
    const stays = row('c', { needsReview: true })
    seed(ALL, [...ticked, stays])
    seed(REVIEW, [...ticked, stays])
    const changes = keyChange('review', ticked)!
    await changeSelection(ticked, changes, { categories, reviewing: true })

    expect(sent()).toEqual([{ ids: ['a', 'b'], needsReview: false }])
    expect(read(REVIEW).map(({ id }) => id)).toEqual(['c'])
    expect(read(ALL).map((item) => item.needsReview)).toEqual([
      false,
      false,
      true,
    ])
    expect(shown.toast.mock.lastCall![0].text).toBe('2 opérations validées')

    await undo()
    expect(sent()[1]).toMatchObject({ ids: ['a', 'b'], needsReview: true })
  })

  it('« Revue » cannot act when none waits', () => {
    expect(keyChange('review', [row('a'), row('b')])).toBeNull()
  })

  it('puts the rows back and says so when the server refuses', async () => {
    const ticked = [row('a'), row('b')]
    seed(ALL, ticked)
    api.transactionsControllerBulkUpdate.mockRejectedValue(new Error('refused'))
    const done = await changeSelection(
      ticked,
      { isOneOff: true },
      { categories, reviewing: false },
    )

    expect(done).toBe(false)
    expect(read(ALL)).toEqual(ticked)
    expect(shown.toastFailed).toHaveBeenCalledOnce()
  })

  it('splits again an operation whose split a category ended', async () => {
    const parts = [
      { categoryId: groceries.id, amountCents: -1000 },
      { categoryId: salary.id, amountCents: -500 },
    ]
    const ticked = [row('a', { splits: parts as TransactionDto['splits'] })]
    seed(ALL, ticked)
    await changeSelection(
      ticked,
      { categoryId: groceries.id },
      { categories, reviewing: false },
    )
    shown.toast.mock.lastCall![0].action.run()
    await vi.waitFor(() =>
      expect(api.transactionsControllerSplit).toHaveBeenCalledWith({
        path: { id: 'a' },
        body: { parts },
      }),
    )
  })
})
