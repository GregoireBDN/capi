import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccountDto,
  CategoryDto,
  ContactDto,
  TransactionDto,
} from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { currentDay } from '@capi/shared/calendar'
import { ManualTransactionSheet } from './ManualTransactionSheet'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  contactsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  categoriesControllerCreate: vi.fn(),
  transactionsControllerManualSuggestions: vi.fn(),
  transactionsControllerCreateManual: vi.fn(),
  receivablesControllerCreateDebt: vi.fn(),
  receivablesControllerRemove: vi.fn(),
  contactChargesControllerCreate: vi.fn(),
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

/** Synthetic data only. */
const SAM = {
  id: 'a0000000-0000-4000-8000-000000000002',
  name: 'Sam',
  matchLabels: [],
  repaymentDay: null,
  archivedAt: null,
  owedToMeCents: 0,
  iOweCents: 0,
  alwaysPayAhead: false,
  usualShareBps: 5_000,
  photoAt: null,
  link: null,
} satisfies ContactDto
const PAID_BY_SAM = { person: { contactId: SAM.id, name: SAM.name } }
const category = (id: string, name: string): CategoryDto => ({
  id,
  slug: id,
  name,
  kind: 'expense',
  color: null,
  icon: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
})
const RESTAURANTS = category('cat-restaurants', 'Restaurants')
const GROCERIES = category('cat-groceries', 'Courses')
const CHECKING = {
  id: 'acc-1',
  name: 'Compte courant',
  type: 'checking',
  archivedAt: null,
  balanceCents: 100_000,
} as unknown as AccountDto

/** The owner's part of a dinner Sam paid, as the API gives it back. */
const debt = {
  id: 't0000000-0000-4000-8000-000000000001',
  shares: [{ id: 'r0000000-0000-4000-8000-000000000001', direction: 'i_owe' }],
} as unknown as TransactionDto

const plain = (text: unknown) => String(text).replace(/\s/g, ' ')
const next = () => screen.getByRole('button', { name: 'Suivant' })

function open(paidBy: { person: typeof PAID_BY_SAM.person | null }) {
  renderWithClient(
    <ManualTransactionSheet open onOpenChange={() => {}} paidBy={paidBy} />,
  )
  return userEvent.setup()
}

/** The amount and its category, then the day: on the options. */
async function fillIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Montant'), '60')
  await user.click(await screen.findByRole('radio', { name: /Restaurants/ }))
  expect(screen.getByRole('radio', { name: /Sam/ })).toBeChecked()
  await user.click(next())
}

describe('« Quelqu’un a payé pour moi » in the « + » flow (#1270)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.accountsControllerList.mockResolvedValue(ok([CHECKING]))
    api.contactsControllerList.mockResolvedValue(ok([SAM]))
    api.categoriesControllerList.mockResolvedValue(ok([RESTAURANTS, GROCERIES]))
    api.transactionsControllerManualSuggestions.mockResolvedValue(
      ok({ items: [], categoryIds: [] }),
    )
    api.receivablesControllerCreateDebt.mockResolvedValue(ok(debt))
    api.receivablesControllerRemove.mockResolvedValue(ok(undefined))
    api.contactChargesControllerCreate.mockResolvedValue(ok({ id: 'c1' }))
  })

  it('asks who paid first, then adds the debt of my part', async () => {
    const user = open({ person: null })
    expect(screen.queryByRole('button', { name: 'Retour' })).toBeNull()
    await user.click(await screen.findByRole('radio', { name: /Sam/ }))
    expect(screen.getByLabelText('Montant')).toHaveFocus()
    expect(
      screen.getByRole('button', { name: 'Sam a payé, changer' }),
    ).toBeInTheDocument()
    // Always an expense: no sign to change.
    expect(
      screen.queryByRole('button', { name: /changer de signe/ }),
    ).toBeNull()
    await fillIn(user)

    // Half by default; past the bill, it can't be added.
    await user.click(screen.getByRole('button', { name: /Je dois à Sam/ }))
    const mine = screen.getByRole('textbox', { name: 'Ma part' })
    expect(mine).toHaveValue('30')
    await user.click(screen.getByRole('radio', { name: '3 personnes' }))
    expect(mine).toHaveValue('20')
    await user.clear(mine)
    await user.type(mine, '70')
    expect(
      screen.getByText(/^Plus que les 60.€ de l’addition$/),
    ).toBeInTheDocument()
    // My part typed: no number is the one.
    expect(screen.queryByRole('radio', { checked: true })).toBeNull()
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Retour aux options' }))
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    expect(api.receivablesControllerCreateDebt).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Je dois à Sam/ }))
    await user.click(screen.getByRole('radio', { name: '2 personnes' }))
    await user.click(screen.getByRole('button', { name: 'Valider' }))
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    // The very row the panel wrote (#359), on none of the owner's accounts.
    await waitFor(() =>
      expect(api.receivablesControllerCreateDebt).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            contactId: SAM.id,
            billCents: 6000,
            partCents: 3000,
            categoryId: RESTAURANTS.id,
            bookingDate: currentDay(),
          },
        }),
      ),
    )
    expect(api.transactionsControllerCreateManual).not.toHaveBeenCalled()
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [message, options] = toast.success.mock.calls[0]
    expect(plain(message)).toBe('Vous devez 30,00 € à Sam')
    options.action.onClick()
    await waitFor(() =>
      expect(api.receivablesControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: debt.shares[0].id } }),
      ),
    )
  })

  it('opens on the amount from a person’s page', async () => {
    open(PAID_BY_SAM)
    expect(await screen.findByLabelText('Montant')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Sam a payé, changer' }),
    ).toBeInTheDocument()
  })

  it('« Chaque mois » can start next month, this one settled (#1027, #1036)', async () => {
    const user = open(PAID_BY_SAM)
    await fillIn(user)
    await user.type(screen.getByLabelText('Libellé'), 'Salle de sport')
    await user.click(screen.getByRole('button', { name: /Je dois à Sam/ }))
    await user.click(screen.getByRole('switch', { name: /Chaque mois/ }))
    const from = screen.getByRole('radiogroup', { name: 'À partir de' })
    await user.click(within(from).getAllByRole('radio')[1])
    await user.click(screen.getByRole('button', { name: 'Retour aux options' }))
    expect(
      plain(screen.getByRole('button', { name: /Je dois à Sam/ }).textContent),
    ).toContain('30,00 € / mois')
    // What Capi would not keep on each month's debt is not asked.
    expect(screen.queryByLabelText('Note')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(api.contactChargesControllerCreate).toHaveBeenCalledTimes(1),
    )
    const { body } = api.contactChargesControllerCreate.mock.calls[0][0]
    expect(body).toEqual({
      contactId: SAM.id,
      billCents: 6000,
      partCents: 3000,
      categoryId: RESTAURANTS.id,
      bookingDate: expect.any(String),
      label: 'Salle de sport',
    })
    expect(body.bookingDate > currentDay()).toBe(true)
    expect(api.receivablesControllerCreateDebt).not.toHaveBeenCalled()
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(plain(toast.success.mock.calls[0][0])).toMatch(
      /^30,00 € par mois à Sam, dès le /,
    )
  })

  it('creates a missing category from the search and moves on', async () => {
    const created = category('cat-new', 'Cinéma')
    api.categoriesControllerCreate.mockResolvedValue(ok(created))
    const user = open(PAID_BY_SAM)
    await user.type(await screen.findByLabelText('Montant'), '60')
    await user.click(
      await screen.findByRole('button', { name: /Toutes les catégories/ }),
    )
    await user.type(
      await screen.findByRole('searchbox', {
        name: 'Rechercher une catégorie',
      }),
      'Cinéma',
    )
    api.categoriesControllerList.mockResolvedValue(
      ok([RESTAURANTS, GROCERIES, created]),
    )
    await user.click(
      screen.getByRole('button', { name: /Nouvelle catégorie « Cinéma »/ }),
    )
    expect(await screen.findByRole('radio', { name: /Sam/ })).toBeChecked()
    expect(api.categoriesControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ name: 'Cinéma', kind: 'expense' }),
      }),
    )
  })
})
