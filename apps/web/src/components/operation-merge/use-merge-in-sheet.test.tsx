import { Dialog, DialogContent, DialogTitle } from '@capi/ui'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TransactionDto } from '#/api/types.gen'
import { useMergeInSheet } from './use-merge-in-sheet'

const api = vi.hoisted(() => ({
  transactionMergeControllerCandidates: vi.fn(),
  transactionMergeControllerPreview: vi.fn(),
  transactionMergeControllerMerge: vi.fn(),
}))
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('#/lib/toast', () => ({ toast }))

const line = (id: string, bookingDate: string) => ({
  id,
  name: 'Streamfake',
  rawLabel: 'STREAMFAKE',
  bookingDate,
  amountCents: -1_099,
  categoryId: null,
  categoryName: null,
  categoryColor: null,
  categoryIcon: null,
})
const expected = line('planned', '2026-10-05')
const bank = { ...line('bank', '2026-10-06'), sameMerchant: false }
const KEY = { name: 'Fusionner avec la banque' }

function Sheet({
  item,
  dirty,
  onDone,
}: {
  item: TransactionDto
  dirty: boolean
  onDone: () => void
}) {
  const merge = useMergeInSheet({ open: true, item, dirty, onDone })
  return (
    <Dialog open>
      <DialogContent aria-describedby={undefined}>
        {merge.mergePages || <DialogTitle>Fiche</DialogTitle>}
        {!merge.mergePages && merge.mergeKey}
      </DialogContent>
    </Dialog>
  )
}

function show({ planned = true, dirty = false, onDone = vi.fn() } = {}) {
  const item = {
    id: 'planned',
    expectedRecurringItemId: planned ? 'subscription' : null,
  } as TransactionDto
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <Sheet item={item} dirty={dirty} onDone={onDone} />
    </QueryClientProvider>,
  )
}

describe('« Fusionner avec la banque » on a planned operation (#1904)', () => {
  beforeEach(() => {
    const answer = (data: unknown) => ({
      data,
      response: { ok: true, status: 200 },
    })
    api.transactionMergeControllerCandidates.mockResolvedValue(
      answer({ expected, candidates: [bank] }),
    )
    api.transactionMergeControllerPreview.mockResolvedValue(
      answer({
        expected,
        kept: bank,
        takes: [],
        conflicts: [],
        blockedBy: null,
      }),
    )
    api.transactionMergeControllerMerge.mockResolvedValue(answer({}))
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('opens the preview in place of the sheet, then merges', async () => {
    const onDone = vi.fn()
    show({ onDone })
    await userEvent.click(await screen.findByRole('button', KEY))
    expect(screen.queryByText(/Fiche/)).toBeNull()
    const merge = await screen.findByRole('button', { name: 'Fusionner' })
    await waitFor(() => expect(merge).toHaveProperty('disabled', false))
    await userEvent.click(merge)
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(api.transactionMergeControllerMerge).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: 'planned' },
        body: { transactionId: 'bank', choices: [] },
      }),
    )
  })

  it('asks to save first: a merge would drop what was changed', async () => {
    show({ dirty: true })
    await userEvent.click(await screen.findByRole('button', KEY))
    expect(toast.error).toHaveBeenCalledWith(
      'Enregistre d’abord tes changements',
    )
    expect(screen.getByText(/Fiche/)).toBeTruthy()
  })

  it('shows no key when no bank row may be it', async () => {
    api.transactionMergeControllerCandidates.mockResolvedValue({
      data: { expected, candidates: [] },
      response: { ok: true, status: 200 },
    })
    show()
    await waitFor(() =>
      expect(api.transactionMergeControllerCandidates).toHaveBeenCalled(),
    )
    expect(screen.queryByRole('button', KEY)).toBeNull()
  })

  it('asks nothing of an ordinary operation', () => {
    show({ planned: false })
    expect(api.transactionMergeControllerCandidates).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', KEY)).toBeNull()
  })
})
