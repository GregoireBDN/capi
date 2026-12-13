import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactOwedDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { AlwaysOffsetCard } from './AlwaysOffsetCard'

const api = vi.hoisted(() => ({ contactsControllerUpdate: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Camille shares a monthly debit, nothing owed either way. Synthetic. */
const CAMILLE = 'a0000000-0000-4000-8000-000000000003'
const empty = {
  totals: { totalCents: 0, repaidCents: 0, forgivenCents: 0, openCents: 0 },
  open: [],
  history: [],
}
const data = {
  contact: {
    id: CAMILLE,
    name: 'Camille',
    matchLabels: ['CAMILLE FICTIVE'],
    repaymentDay: null,
    archivedAt: null,
    owedToMeCents: 0,
    iOweCents: 0,
    alwaysOffset: false,
    alwaysPayAhead: false,
    link: null,
  },
  owedToMe: empty,
  iOwe: empty,
  offsets: [],
  sharedItems: [{ direction: 'debit' }],
} as unknown as ContactOwedDto

describe('AlwaysOffsetCard (#1070)', () => {
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })
  beforeEach(() => {
    api.contactsControllerUpdate.mockResolvedValue(
      ok({ ...data.contact, alwaysPayAhead: true }),
    )
  })

  it('offers « Toujours régler d’avance » once a debit is shared, and turns it on', async () => {
    const user = userEvent.setup()
    renderWithClient(<AlwaysOffsetCard data={data} />)
    // Never owed both ways: no « Toujours compenser ».
    expect(screen.queryByText('Toujours compenser')).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('switch', { name: 'Toujours régler d’avance' }),
    )
    expect(api.contactsControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: CAMILLE },
        body: { alwaysPayAhead: true },
      }),
    )
  })
})
