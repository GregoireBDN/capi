import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { ManualTransactionSheet } from './ManualTransactionSheet'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  contactsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  categorySharesControllerList: vi.fn(),
  transactionsControllerManualSuggestions: vi.fn(),
  transactionsControllerCreateManual: vi.fn(),
}))
vi.mock('#/api', () => api)
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

// jsdom has none; the switches measure themselves.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** Synthetic data only: groceries are 60-40 with Camille. */
const GROCERIES = {
  id: 'groceries',
  slug: 'groceries',
  name: 'Courses',
  kind: 'expense',
  archivedAt: null,
} as CategoryDto
const CHECKING = {
  id: 'acc-1',
  name: 'Compte courant',
  type: 'checking',
  archivedAt: null,
  balanceCents: 100_000,
} as unknown as AccountDto
const camille = {
  contactId: 'a0000000-0000-4000-8000-000000000001',
  contactName: 'Camille',
  bps: 4_000,
  usual: true,
  from: '2026-01-01',
}

/** 64 € of groceries, on the options. */
async function addGroceries() {
  const user = userEvent.setup()
  renderWithClient(<ManualTransactionSheet open onOpenChange={() => {}} />)
  await user.type(await screen.findByLabelText('Montant'), '64')
  await user.click(await screen.findByRole('radio', { name: /Courses/ }))
  await user.click(screen.getByRole('button', { name: 'Suivant' }))
  await screen.findByRole('img', { name: /^Toi 38,40.€, Camille 25,60.€$/ })
  return user
}
const sent = () =>
  api.transactionsControllerCreateManual.mock.calls[0][0].body as object

describe('an expense in a shared category (#1879)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.accountsControllerList.mockResolvedValue(ok([CHECKING]))
    api.contactsControllerList.mockResolvedValue(ok([]))
    api.categoriesControllerList.mockResolvedValue(ok([GROCERIES]))
    api.categorySharesControllerList.mockResolvedValue(
      ok([{ category: GROCERIES, parts: [camille], ownBps: 6_000 }]),
    )
    api.transactionsControllerManualSuggestions.mockResolvedValue(
      ok({ items: [], categoryIds: [] }),
    )
    api.transactionsControllerCreateManual.mockResolvedValue(
      ok({ id: 't1', shares: [] }),
    )
  })

  it('is shared by the API, nothing to send', async () => {
    const user = await addGroceries()
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(api.transactionsControllerCreateManual).toHaveBeenCalled(),
    )
    expect(sent()).not.toHaveProperty('justForMe')
    expect(sent()).toMatchObject({ amountCents: 6_400 })
  })

  it('is left out with « Juste pour moi »', async () => {
    const user = await addGroceries()
    await user.click(screen.getByRole('switch', { name: 'Juste pour moi' }))
    expect(screen.getByRole('img', { name: /^Toi 64,00.€$/ })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(api.transactionsControllerCreateManual).toHaveBeenCalled(),
    )
    expect(sent()).toMatchObject({ amountCents: 6_400, justForMe: true })
  })
})
