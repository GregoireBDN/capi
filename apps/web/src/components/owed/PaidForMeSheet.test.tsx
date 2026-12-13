import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CategoryDto, ContactDto, TransactionDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { currentDay } from '#/lib/calendar'
import { pickCategory } from '#/test/category-picker'
import {
  firstPaidForMeStep,
  nextPaidForMeStep,
  PaidForMeSheet,
} from './PaidForMeSheet'

const api = vi.hoisted(() => ({
  contactsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  categoriesControllerCreate: vi.fn(),
  transactionsControllerManualSuggestions: vi.fn(),
  receivablesControllerCreateDebt: vi.fn(),
  receivablesControllerRemove: vi.fn(),
  contactChargesControllerCreate: vi.fn(),
}))
vi.mock('#/api', () => api)

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

/** Synthetic data only. */
const SAM: ContactDto = {
  id: 'a0000000-0000-4000-8000-000000000002',
  name: 'Sam',
  matchLabels: [],
  repaymentDay: null,
  archivedAt: null,
  owedToMeCents: 0,
  iOweCents: 0,
  alwaysOffset: false,
  alwaysPayAhead: false,
  link: null,
}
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

/** The owner's part of a dinner Sam paid, as the API gives it back. */
const debt = {
  id: 't0000000-0000-4000-8000-000000000001',
  shares: [{ id: 'r0000000-0000-4000-8000-000000000001', direction: 'i_owe' }],
} as unknown as TransactionDto

/** The step shown, from the bar's description (« Étape 2 sur 4 : … »). */
function stepShown() {
  return screen.getByText(/^Étape \d sur 4/).textContent
}

describe('PaidForMeSheet in four steps (#394)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.contactsControllerList.mockResolvedValue(ok([SAM]))
    api.categoriesControllerList.mockResolvedValue(ok([RESTAURANTS, GROCERIES]))
    api.transactionsControllerManualSuggestions.mockResolvedValue(
      ok({ items: [], categoryIds: [] }),
    )
    api.receivablesControllerCreateDebt.mockResolvedValue(ok(debt))
    api.receivablesControllerRemove.mockResolvedValue(ok(undefined))
  })

  it('asks who paid, the category, the bill then my part, and adds the debt', async () => {
    const user = userEvent.setup()
    renderWithClient(<PaidForMeSheet open onOpenChange={() => {}} />)

    expect(stepShown()).toBe('Étape 1 sur 4 : Qui a payé')
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
    // A tap moves on.
    await user.click(await screen.findByRole('radio', { name: /Sam/ }))
    expect(stepShown()).toBe('Étape 2 sur 4 : Catégorie')

    await pickCategory(user, 'Restaurants')
    expect(stepShown()).toBe('Étape 3 sur 4 : Addition')
    const bill = screen.getByLabelText('Addition payée par Sam')
    expect(bill).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
    await user.type(bill, '60')
    await user.click(screen.getByRole('button', { name: 'Suivant' }))

    expect(stepShown()).toBe('Étape 4 sur 4 : Ma part')
    // « On était combien ? »: 2 (half) by default, in one row of tiles.
    const owed = () => screen.getByText('Je dois à Sam').parentElement
    const mine = screen.getByLabelText('Ma part')
    expect(screen.getByRole('radio', { name: '2' })).toBeChecked()
    expect(mine).toHaveValue('30')
    expect(owed()).toHaveTextContent(/30,00/)
    await user.click(screen.getByRole('radio', { name: '3' }))
    expect(mine).toHaveValue('20')
    expect(owed()).toHaveTextContent(/20,00/)
    // « 6+ »: 6, then − / + beyond.
    await user.click(screen.getByRole('radio', { name: '6 ou plus' }))
    expect(mine).toHaveValue('10')
    await user.click(
      screen.getByRole('button', { name: 'Une personne de plus' }),
    )
    expect(screen.getByText('7 personnes')).toBeInTheDocument()
    expect(mine).toHaveValue('8,57')
    // A typed part of my own; past the bill, it can't be added.
    await user.click(screen.getByRole('button', { name: 'Autre montant' }))
    expect(mine).toHaveFocus()
    await user.clear(mine)
    await user.type(mine, '70')
    expect(owed()).toHaveTextContent('plus que l’addition')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()
    expect(
      within(screen.getByRole('radiogroup', { name: /On était combien/ }))
        .getAllByRole('radio')
        .filter((r) => r.getAttribute('aria-checked') === 'true'),
    ).toHaveLength(0)
    // Back to half.
    await user.click(screen.getByRole('radio', { name: '2' }))
    expect(owed()).toHaveTextContent(/30,00/)
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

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
    // The toast's « Annuler » removes the debt.
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [message, options] = toast.success.mock.calls[0]
    expect(String(message).replace(/\s/g, ' ')).toBe('Vous devez 30,00 € à Sam')
    options.action.onClick()
    await waitFor(() =>
      expect(api.receivablesControllerRemove).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: debt.shares[0].id } }),
      ),
    )
  })

  it('opens a hand-over at its first empty step, then goes in order, « Suivant » on what is filled', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PaidForMeSheet
        open
        onOpenChange={() => {}}
        initial={{
          categoryId: GROCERIES.id,
          billCents: 4500,
          bookingDate: currentDay(),
          label: 'Marché',
        }}
      />,
    )
    expect(stepShown()).toBe('Étape 1 sur 4 : Qui a payé')
    await user.click(await screen.findByRole('radio', { name: /Sam/ }))
    // The category handed over is there: « Suivant » moves on.
    expect(stepShown()).toBe('Étape 2 sur 4 : Catégorie')
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(stepShown()).toBe('Étape 3 sur 4 : Addition')
    expect(screen.getByLabelText('Addition payée par Sam')).toHaveValue('45')
    expect(screen.getByLabelText('Libellé')).toHaveValue('Marché')
    await user.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(stepShown()).toBe('Étape 4 sur 4 : Ma part')
    expect(screen.getByText('Je dois à Sam').parentElement).toHaveTextContent(
      /22,50/,
    )
    // Choosing someone else again goes on to the category, in order.
    await user.click(screen.getByRole('button', { name: /1\. Sam/ }))
    expect(stepShown()).toBe('Étape 1 sur 4 : Qui a payé')
    await user.click(screen.getByRole('radio', { name: /Sam/ }))
    expect(stepShown()).toBe('Étape 2 sur 4 : Catégorie')
  })

  it('« Chaque mois » notes it again on that day every month (#1027)', async () => {
    const user = userEvent.setup()
    api.contactChargesControllerCreate.mockResolvedValue(ok({ id: 'c1' }))
    renderWithClient(
      <PaidForMeSheet
        open
        onOpenChange={() => {}}
        initial={{
          person: { contactId: SAM.id, name: SAM.name },
          categoryId: RESTAURANTS.id,
          billCents: 3000,
          bookingDate: '2026-12-05',
          label: 'Salle de sport',
        }}
      />,
    )
    expect(stepShown()).toBe('Étape 4 sur 4 : Ma part')
    expect(screen.queryByText(/de chaque mois/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Chaque mois/ }))
    expect(screen.getByText('Puis le 5 de chaque mois')).toBeInTheDocument()
    expect(
      screen.getByText((text) => text.replace(/\s/g, ' ') === '15,00 € / mois'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(api.contactChargesControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            contactId: SAM.id,
            billCents: 3000,
            partCents: 1500,
            categoryId: RESTAURANTS.id,
            bookingDate: '2026-12-05',
            label: 'Salle de sport',
          },
        }),
      ),
    )
    expect(api.receivablesControllerCreateDebt).not.toHaveBeenCalled()
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(String(toast.success.mock.calls[0][0]).replace(/\s/g, ' ')).toBe(
      'Vous devez 15,00 € à Sam, chaque mois',
    )
  })

  it('« Chaque mois » can start next month, this one settled (#1036)', async () => {
    const user = userEvent.setup()
    api.contactChargesControllerCreate.mockResolvedValue(ok({ id: 'c1' }))
    renderWithClient(
      <PaidForMeSheet
        open
        onOpenChange={() => {}}
        initial={{
          person: { contactId: SAM.id, name: SAM.name },
          categoryId: RESTAURANTS.id,
          billCents: 3000,
          bookingDate: '2026-12-01',
          label: 'Salle de sport',
        }}
      />,
    )
    await user.click(screen.getByRole('radio', { name: /Chaque mois/ }))
    await user.click(screen.getByRole('radio', { name: /1 janv\./ }))
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    await waitFor(() =>
      expect(api.contactChargesControllerCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ bookingDate: '2027-01-01' }),
        }),
      ),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(String(toast.success.mock.calls[0][0]).replace(/\s/g, ' ')).toBe(
      'Vous devrez 15,00 € à Sam chaque mois, dès le 1 janv.',
    )
  })

  it('opens at the category from a person’s page', async () => {
    renderWithClient(
      <PaidForMeSheet
        open
        onOpenChange={() => {}}
        initial={{ person: { contactId: SAM.id, name: SAM.name } }}
      />,
    )
    expect(stepShown()).toBe('Étape 2 sur 4 : Catégorie')
  })

  it('creates a missing category from the search and moves on', async () => {
    const user = userEvent.setup()
    const created = category('cat-new', 'Cinéma')
    api.categoriesControllerCreate.mockResolvedValue(ok(created))
    renderWithClient(
      <PaidForMeSheet
        open
        onOpenChange={() => {}}
        initial={{ person: { contactId: SAM.id, name: SAM.name } }}
      />,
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
    await waitFor(() => expect(stepShown()).toBe('Étape 3 sur 4 : Addition'))
    expect(api.categoriesControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ name: 'Cinéma', kind: 'expense' }),
      }),
    )
  })
})

describe('the steps’ order', () => {
  const none = { person: false, category: false, bill: false }
  it('opens at the first step to fill in', () => {
    expect(firstPaidForMeStep(none)).toBe('person')
    expect(firstPaidForMeStep({ ...none, person: true })).toBe('category')
    expect(
      firstPaidForMeStep({ person: true, category: true, bill: true }),
    ).toBe('share')
  })
  it('then moves on in order, filled or not', () => {
    expect(nextPaidForMeStep('person')).toBe('category')
    expect(nextPaidForMeStep('category')).toBe('bill')
    expect(nextPaidForMeStep('bill')).toBe('share')
    expect(nextPaidForMeStep('share')).toBe('share')
  })
})
