import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { AddSubscriptionSheet } from './AddSubscriptionSheet'
import { recurringItem } from './test-fixtures'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  contactsControllerList: vi.fn(),
  transactionsControllerList: vi.fn(),
  recurringControllerCreate: vi.fn(),
  recurringControllerChangePlan: vi.fn(),
  recurringControllerDeclarePrepaid: vi.fn(),
  owedLinksControllerSetRecurringShare: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))

if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const TODAY = '2026-11-06'
/** Synthetic data only. */
const categories = [
  { id: 'cat-digital', slug: 'digital', name: 'Numérique' },
  { id: 'cat-fun', slug: 'leisure', name: 'Loisirs' },
].map((category) => ({
  kind: 'expense',
  color: '#7c3aed',
  icon: null,
  archivedAt: null,
  ...category,
})) as unknown as CategoryDto[]

const vps = {
  id: 't1',
  kind: 'expense',
  merchant: 'Hébergeur Exemple',
  rawLabel: 'PAIEMENT CB HEBERGEUR EXEMPLE',
  amountCents: -18_000,
  bookingDate: '2026-10-12',
  accountName: 'Compte test',
  prepaidItemId: null,
  prepaidSuggestion: null,
}

const text = (value: string | null) => (value ?? '').replace(/\s/g, ' ')

function ok<T>(data: T) {
  return Promise.resolve({ data, response: { ok: true, status: 200 } })
}

function setup(item: RecurringItemDto | null = null) {
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AddSubscriptionSheet
        open
        onOpenChange={onOpenChange}
        today={TODAY}
        categories={categories}
        item={item}
      />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), onOpenChange }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const save = () => button('Enregistrer')
const card = () => screen.getByRole('region', { name: 'Résumé' })

describe('AddSubscriptionSheet', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`))
    for (const fn of Object.values(api)) fn.mockReset()
    api.accountsControllerList.mockImplementation(() =>
      ok(
        ['Compte test', 'Second compte'].map((name, i) => ({
          id: `a${i + 1}`,
          name,
          type: 'checking',
          balanceOnly: false,
          archivedAt: null,
        })),
      ),
    )
    api.contactsControllerList.mockImplementation(() =>
      ok([
        { id: 'c1', name: 'Camille', archivedAt: null, usualShareBps: 4_000 },
      ]),
    )
    api.transactionsControllerList.mockImplementation(() =>
      ok({ items: [vps], total: 1, page: 1, limit: 100 }),
    )
    const saved = recurringItem({ id: 'r1', name: 'Streamflix' })
    api.recurringControllerCreate.mockImplementation(() => ok(saved))
    api.recurringControllerChangePlan.mockImplementation(() => ok(saved))
    api.recurringControllerDeclarePrepaid.mockImplementation(() =>
      ok({ item: { ...saved, termMonths: 24 }, previousStatus: null }),
    )
    api.owedLinksControllerSetRecurringShare.mockImplementation(() => ok(saved))
  })
  afterEach(() => vi.useRealTimers())

  it('adds one charged every month, shared, on another account', async () => {
    const { user, onOpenChange } = setup()
    await waitFor(() =>
      expect(button(/^Compte/)).toHaveTextContent('Compte test'),
    )
    expect(save()).toBeDisabled()
    await user.type(screen.getByLabelText('Nom'), 'Streamflix')
    await user.type(
      screen.getByLabelText('Prix de chaque prélèvement'),
      '12,99',
    )
    expect(text(card().textContent)).toContain('155,88 € par an')

    await user.click(button(/^Compte/))
    await user.click(screen.getByRole('radio', { name: 'Second compte' }))
    await user.click(button(/^Partager/))
    await user.click(screen.getByRole('radio', { name: 'Camille' }))
    // Their usual part first (#1879): 60-40.
    expect(
      screen.getByRole('img', { name: /^Toi 7,79.€, Camille 5,20.€$/ }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Montant' }))
    expect(button('Valider')).toBeDisabled()
    await user.type(
      screen.getByLabelText('Part de Camille de chaque prélèvement'),
      '5',
    )
    await user.click(button('Valider'))
    expect(text(button(/^Partager/).textContent)).toContain('Camille · 5,00 €')
    expect(text(card().textContent)).toContain('Ma part 7,99 €')

    await user.click(save())
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(api.recurringControllerCreate).toHaveBeenCalledWith({
      body: {
        name: 'Streamflix',
        amountCents: 1_299,
        cadence: 'monthly',
        startsOn: TODAY,
        creditCents: null,
        accountId: 'a2',
        // None until chosen: filed by its subject (#1772).
        categoryId: null,
      },
      throwOnError: false,
    })
    expect(api.owedLinksControllerSetRecurringShare).toHaveBeenCalledWith({
      path: { id: 'r1' },
      body: { contactId: 'c1', amountCents: 500, from: TODAY },
      throwOnError: false,
    })
  })

  it('declares one paid every two years from its payment', async () => {
    const { user, onOpenChange } = setup()
    await user.click(button(/^Rythme/))
    await user.click(screen.getByRole('radio', { name: 'Tous les 2 ans' }))
    await user.click(await screen.findByRole('button', { name: /^Hébergeur/ }))
    expect(screen.getByLabelText('Nom')).toHaveValue('Hébergeur Exemple')
    expect(button(/^Rythme/)).toHaveTextContent('Tous les 2 ans')
    expect(text(card().textContent)).toContain('7,50 €')
    expect(text(card().textContent)).toContain('Payé 180,00 € le 12 oct.')
    await user.click(save())
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(api.recurringControllerDeclarePrepaid).toHaveBeenCalledWith({
      body: {
        transactionId: 't1',
        termMonths: 24,
        name: 'Hébergeur Exemple',
      },
      throwOnError: false,
    })
    expect(api.recurringControllerCreate).not.toHaveBeenCalled()
  })

  it('goes back from the payments without one: nothing to save', async () => {
    const { user } = setup()
    await user.click(button(/^Rythme/))
    await user.click(screen.getByRole('radio', { name: 'Chaque année' }))
    await user.click(button('Retour'))
    expect(button(/^Paiement/)).toHaveTextContent('Choisir')
    expect(save()).toBeDisabled()
  })

  it('changes a plan: no account, category, share nor payment', async () => {
    const { user } = setup(
      recurringItem({
        id: 'r1',
        name: 'Streamflix',
        typicalAmountCents: 1_299,
        nextExpectedDate: '2026-11-11',
      }),
    )
    expect(screen.getByText('Changer d’offre')).toBeInTheDocument()
    await user.click(button(/^Rythme/))
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(screen.queryByRole('radio', { name: 'Chaque année' })).toBeNull()
    await user.click(button('Retour'))
    expect(screen.queryByRole('button', { name: /^Compte/ })).toBeNull()
    const price = screen.getByLabelText('Prix de chaque prélèvement')
    await user.clear(price)
    await user.type(price, '15')
    await user.type(screen.getByLabelText('Crédit restant'), '20')
    await user.click(save())
    await waitFor(() =>
      expect(api.recurringControllerChangePlan).toHaveBeenCalledWith({
        path: { id: 'r1' },
        body: {
          amountCents: 1_500,
          cadence: 'monthly',
          startsOn: '2026-11-11',
          creditCents: 2_000,
        },
        throwOnError: false,
      }),
    )
  })
})
