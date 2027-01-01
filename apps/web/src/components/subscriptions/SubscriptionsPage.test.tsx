import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { SubscriptionsPage } from './SubscriptionsPage'
import { pickDay } from '#/test/date-field'
import { recurringItem, recurringSummary } from './test-fixtures'
import type * as DocumentQueries from '#/components/documents/queries'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  recurringControllerList: vi.fn(),
  recurringControllerSummary: vi.fn(),
  recurringControllerDetect: vi.fn(),
  recurringControllerUpdate: vi.fn(),
  recurringControllerConfirm: vi.fn(),
  recurringControllerUnfollowed: vi.fn(),
  recurringControllerFollow: vi.fn(),
  recurringControllerAttachCharges: vi.fn(),
  recurringControllerDetachCharges: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
const vault = vi.hoisted(() => ({
  fileDocument: vi.fn(),
  unlinkDocument: vi.fn(),
}))
vi.mock('#/components/documents/queries', async (importOriginal) => ({
  ...(await importOriginal<typeof DocumentQueries>()),
  ...vault,
}))
vi.mock('sonner', () => ({ toast }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string
    search?: Record<string, string>
    children: ReactNode
  }) => (
    <a href={`${to}?${new URLSearchParams(search).toString()}`} {...props}>
      {children}
    </a>
  ),
}))

// Radix Switch measures itself; jsdom has no ResizeObserver.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** Testing Library collapses the narrow no-break spaces `Intl` emits. */
const text = (value: string) => value.replace(/\s/g, ' ')

/** Synthetic data only. */
const subscriptions: CategoryDto = {
  id: 'c0000000-0000-4000-8000-000000000001',
  slug: 'subscriptions',
  name: 'Abonnements',
  kind: 'expense',
  color: '#7c3aed',
  icon: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
}

const items: RecurringItemDto[] = [
  recurringItem({
    id: 'i1',
    name: 'Streamflix',
    searchText: 'Streamflix',
    isSubscription: true,
    categoryId: subscriptions.id,
    categoryName: 'Loisirs',
    categoryColor: '#7c3aed',
    categoryIcon: 'repeat',
    typicalAmountCents: 1_299,
    latestAmountCents: 1_299,
    previousAmountCents: 1_099,
    priceChangeCents: 200,
    priceChangedOn: '2026-03-12',
    yearlyCostCents: 15_588,
    monthlyEquivalentCents: 1_299,
    nextExpectedDate: '2026-11-11',
    occurrences: [
      { transactionId: 'i1-6', date: '2026-06-12', amountCents: 1_299 },
      { transactionId: 'i1-5', date: '2026-05-12', amountCents: 1_299 },
      { transactionId: 'i1-4', date: '2026-04-12', amountCents: 1_299 },
      { transactionId: 'i1-3', date: '2026-03-12', amountCents: 1_299 },
      { transactionId: 'i1-2', date: '2026-02-12', amountCents: 1_099 },
      { transactionId: 'i1-1', date: '2026-01-12', amountCents: 1_099 },
    ],
  }),
  recurringItem({
    id: 'i2',
    name: 'Cotisation carte',
    cadence: 'yearly',
    detectedCadence: 'yearly',
    typicalAmountCents: 4_800,
    yearlyCostCents: 4_800,
    monthlyEquivalentCents: 400,
    nextExpectedDate: '2027-03-15',
  }),
  recurringItem({
    id: 'i3',
    name: 'Vidéo Exemple',
    isSubscription: true,
    active: false,
    lastSeenDate: '2026-07-09',
    nextExpectedDate: '2026-08-09',
  }),
  recurringItem({
    id: 's1',
    name: 'Assureur Exemple',
    status: 'suggested',
    confidence: 0.92,
  }),
  recurringItem({
    id: 's2',
    name: 'Énergie Exemple',
    status: 'suggested',
    amountType: 'variable',
    minAmountCents: 6_400,
    maxAmountCents: 11_200,
    typicalAmountCents: 8_400,
    confidence: 0.55,
  }),
]

function ok<T>(data: T) {
  return Promise.resolve({
    data,
    response: new Response(null, { status: 200 }),
  })
}

function renderPage(accountId?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <SubscriptionsPage accountId={accountId} />
    </QueryClientProvider>,
  )
}

describe('SubscriptionsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-06T10:00:00Z'))
    for (const fn of Object.values(api)) fn.mockReset()
    api.categoriesControllerList.mockImplementation(() => ok([subscriptions]))
    api.recurringControllerList.mockImplementation(() => ok(items))
    api.recurringControllerSummary.mockImplementation(() =>
      ok(
        recurringSummary({
          debits: {
            monthlyCents: 1_699,
            yearlyCents: 20_388,
            count: 2,
            fixed: { monthlyCents: 1_699, yearlyCents: 20_388, count: 2 },
            variable: { monthlyCents: 0, yearlyCents: 0, count: 0 },
            subscriptions: {
              monthlyCents: 1_299,
              yearlyCents: 15_588,
              count: 1,
            },
          },
          credits: { monthlyCents: 250_000, yearlyCents: 3_000_000, count: 1 },
          suggestedCount: 2,
        }),
      ),
    )
    api.recurringControllerDetect.mockImplementation(() =>
      ok({
        detectedCount: 3,
        createdCount: 2,
        updatedCount: 1,
        removedCount: 0,
        suggestedCount: 2,
      }),
    )
    api.recurringControllerUpdate.mockImplementation(
      ({
        path,
        body,
      }: {
        path: { id: string }
        body: Partial<RecurringItemDto>
      }) => ok({ ...items.find((i) => i.id === path.id)!, ...body }),
    )
    api.recurringControllerConfirm.mockImplementation(() =>
      ok({ confirmedCount: 1 }),
    )
    api.recurringControllerUnfollowed.mockImplementation(() => ok([]))
    api.accountsControllerList.mockImplementation(() =>
      ok([{ id: 'other-account', name: 'Livret test', type: 'savings' }]),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('answers with the monthly total, the sum of its sections (#545)', async () => {
    renderPage()
    const answer = await screen.findByRole('region', { name: 'Chaque mois' })
    // Streamflix (12,99 €) + Cotisation carte (48 € a year); the inactive
    // item, the suggestions and the incomes are left out. The big figure
    // shows whole euros (#1162): 16,99 € reads 17 €.
    expect(text(answer.textContent)).toContain('17 €')
    expect(text(answer.textContent)).toContain('204 € par an')
    // Each list's title says what it costs a month (#1878).
    const titleOf = (name: string) =>
      text(
        screen.getByRole('heading', { name, level: 2 }).parentElement!
          .textContent,
      )
    expect(titleOf('Abonnements')).toBe('Abonnements13 € par mois')
    expect(titleOf('Charges fixes')).toBe('Charges fixes4 € par mois')
    // One bar, the biggest part first, each a link to its list.
    const links = within(answer).getAllByRole('link')
    expect(links.map((link) => text(link.getAttribute('aria-label')!))).toEqual(
      ['Abonnements : 13 € par mois', 'Charges fixes : 4 € par mois'],
    )
    expect(text(links[1].textContent)).toContain('4 €')
    expect(links[0]).toHaveAttribute('href', '#recurring-abonnements')
    // A global view: no next debit under the total (2026-12-19).
    expect(text(answer.textContent)).not.toContain('Prochain')
    // No button to start the detection: it runs after every import.
    expect(
      screen.queryByRole('button', { name: 'Analyser mes opérations' }),
    ).toBeNull()
  })

  it('keeps one account’s only when opened from it (#1277)', async () => {
    api.recurringControllerList.mockImplementation(() =>
      ok([
        ...items,
        recurringItem({
          id: 'i9',
          accountId: 'other-account',
          name: 'Alarme Exemple',
          yearlyCostCents: 24_000,
        }),
      ]),
    )
    renderPage('other-account')
    expect(
      await screen.findByRole('button', { name: 'Modifier Alarme Exemple' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Modifier Streamflix' }),
    ).toBeNull()
    expect(screen.queryByText('Assureur Exemple')).toBeNull()
    expect(
      text(screen.getByRole('region', { name: 'Chaque mois' }).textContent),
    ).toContain('20 €')
    expect(await screen.findByText('Livret test')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Tous les comptes' }),
    )
    expect(navigate).toHaveBeenCalledWith({ to: '/subscriptions', search: {} })
  })

  it('shows the bank of each paying account when there are several (#1972)', async () => {
    const [first, second] = items
    api.accountsControllerList.mockImplementation(() =>
      ok([
        {
          id: first.accountId,
          name: 'Compte courant',
          type: 'checking',
          institution: 'CIC',
        },
        {
          id: 'other-account',
          name: 'Compte perso',
          type: 'checking',
          institution: null,
        },
      ]),
    )
    api.recurringControllerList.mockImplementation(() =>
      ok([first, { ...second, accountId: 'other-account' }]),
    )
    renderPage()
    const paid = await screen.findByRole('button', {
      name: 'Modifier Streamflix, payé par Compte courant',
    })
    expect(paid.querySelector('[data-slot="paid-by"] img')).toHaveAttribute(
      'src',
      '/banks/cic.png',
    )
    const other = screen.getByRole('button', {
      name: 'Modifier Cotisation carte, payé par Compte perso',
    })
    expect(other.querySelector('[data-slot="paid-by"] svg')).not.toBeNull()
  })

  it('shows no bank while one account pays everything (#1972)', async () => {
    renderPage()
    const row = await screen.findByRole('button', {
      name: 'Modifier Streamflix',
    })
    expect(row.querySelector('[data-slot="paid-by"]')).toBeNull()
  })

  it('never searches again because the filtered account has none (#1277)', async () => {
    renderPage('other-account')
    expect(await screen.findByText('Rien sur ce compte')).toBeInTheDocument()
    expect(api.recurringControllerDetect).not.toHaveBeenCalled()
  })

  it('lists confirmed items with price change, cadence and inactive badges', async () => {
    renderPage()
    const row = await screen.findByRole('button', {
      name: 'Modifier Streamflix',
    })
    expect(text(row.textContent)).toMatch(/^S?Streamflix.*12,99 €$/)
    expect(text(row.textContent)).toContain('+2,00 € depuis mars')
    // One short line; the price change is an arrow, named for screen
    // readers, and in words in the editor (#545).
    expect(text(row.textContent)).toContain('dans 5 jours')
    // In its section's white card, its mark in the one blue (#1878).
    expect(
      within(screen.getByRole('region', { name: 'Abonnements' })).getByRole(
        'button',
        { name: 'Modifier Streamflix' },
      ),
    ).toBe(row)

    const yearly = screen.getByRole('button', {
      name: 'Modifier Cotisation carte',
    })
    expect(text(yearly.textContent)).toContain('48,00 € / an')

    const inactive = screen.getByRole('button', {
      name: 'Modifier Vidéo Exemple',
    })
    expect(inactive.textContent).toContain('Inactif')
  })

  it('shows a prepaid plan monthly, and its renewal to keep or cancel (#314)', async () => {
    const user = userEvent.setup()
    const plan = recurringItem({
      id: 'p1',
      name: 'Hébergeur Exemple',
      isSubscription: true,
      categoryName: 'Loisirs',
      cadence: 'yearly',
      termMonths: 24,
      typicalAmountCents: 18_000,
      latestAmountCents: 18_000,
      monthlyEquivalentCents: 750,
      yearlyCostCents: 9_000,
      lastSeenDate: '2024-11-20',
      nextExpectedDate: '2026-11-20',
      renewalDate: '2026-11-20',
      renewalReminder: true,
    })
    api.recurringControllerList.mockImplementation(() => ok([...items, plan]))
    api.recurringControllerUpdate.mockImplementation(() =>
      ok({ ...plan, renewalReminder: false }),
    )
    renderPage()
    const subscriptionsCard = await screen.findByRole('region', {
      name: 'Abonnements',
    })
    const row = within(subscriptionsCard).getByRole('button', {
      name: 'Modifier Hébergeur Exemple',
    })
    expect(text(row.textContent)).toMatch(/Hébergeur Exemple.*7,50 €$/)
    expect(text(row.textContent)).toContain('Renouvellement dans 14 jours')
    // « À vérifier » holds it, in its own group.
    const reminders = screen.getByRole('region', { name: 'À renouveler' })
    expect(text(reminders.textContent)).toMatch(/Hébergeur Exemple.*180,00 €/)
    expect(text(reminders.textContent)).toContain('fin dans 14 jours')
    // A tap opens the decision: what it is, then « Garder » / « Résilier ».
    await user.click(
      within(reminders).getByRole('button', {
        name: 'Ouvrir Hébergeur Exemple',
      }),
    )
    const sheet = await screen.findByRole('dialog')
    expect(text(sheet.textContent)).toContain('Payé tous les 2 ans')
    await user.click(within(sheet).getByRole('button', { name: 'Garder' }))
    await waitFor(() =>
      expect(api.recurringControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'p1' },
          body: { keepRenewal: true },
        }),
      ),
    )
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('· Hébergeur Exemple'),
      expect.objectContaining({ action: expect.anything() }),
    )

    // « Résilier » opens the cancellation, set to the renewal date.
    await user.click(
      within(reminders).getByRole('button', {
        name: 'Ouvrir Hébergeur Exemple',
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Résilier' }))
    expect(
      await screen.findByRole('heading', {
        name: 'Résilier Hébergeur Exemple',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'FinAu renouvellement' }),
    ).toBeInTheDocument()
  })

  it('confirms or dismisses a suggestion', async () => {
    const user = userEvent.setup()
    renderPage()
    // A tap opens a summary to confirm or ignore (2026-12-19).
    await user.click(
      await screen.findByRole('button', { name: 'Ouvrir Assureur Exemple' }),
    )
    await user.click(await screen.findByRole('button', { name: 'Confirmer' }))
    await waitFor(() =>
      expect(api.recurringControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 's1' },
          body: { status: 'confirmed' },
        }),
      ),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Ouvrir Énergie Exemple' }),
    )
    await user.click(await screen.findByRole('button', { name: 'Ignorer' }))
    await waitFor(() =>
      expect(api.recurringControllerUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: { id: 's2' },
          body: { status: 'dismissed' },
        }),
      ),
    )
  })

  it('opens an « Abonnements » expense not followed yet: « C’est … », follow or drop, each undoable (#784, #938)', async () => {
    const expense = {
      transactionId: 't1',
      name: 'Eur',
      amountCents: 799,
      bookingDate: '2026-10-12',
      rawLabel: 'PAIEMENT CB 1210 PARIS 7,99 EUR',
      accountId: 'a1',
      accountName: 'Compte courant',
      looksLike: {
        id: 'm1',
        name: 'Musicly',
        amountCents: 799,
        day: 12,
        categoryColor: '#6250d6',
      },
      occurrences: [
        { transactionId: 't1', date: '2026-10-12', amountCents: 799 },
      ],
    }
    api.recurringControllerUnfollowed.mockImplementation(() => ok([expense]))
    api.recurringControllerFollow.mockImplementation(() =>
      ok({ item: items[0], previousStatus: null }),
    )
    api.recurringControllerAttachCharges.mockImplementation(() =>
      ok({ item: { ...items[0], name: 'Musicly' }, absorbed: [] }),
    )
    const user = userEvent.setup()
    renderPage()
    const card = (await screen.findByText('Pas suivis')).closest('section')!
    expect(text(card.textContent)).toMatch(/12 oct\..*Musicly \?.*7,99 €/)
    expect(card.textContent).toContain('Musicly ?')
    // No ✓ / ✕ on the row any more: it opens its sheet.
    const open = () =>
      user.click(within(card).getByRole('button', { name: /^Eur/ }))
    await open()
    expect(
      await screen.findByRole('dialog', { name: 'Pas suivi' }),
    ).toHaveTextContent('12 oct.')
    await user.click(screen.getByRole('button', { name: 'C’est Musicly' }))
    await waitFor(() =>
      expect(api.recurringControllerAttachCharges).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'm1' },
          body: { transactionIds: ['t1'] },
        }),
      ),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Rangé dans Musicly',
        expect.objectContaining({
          action: expect.objectContaining({ label: 'Annuler' }),
        }),
      ),
    )
    await open()
    await user.click(
      await screen.findByRole('button', { name: 'Suivre comme nouveau' }),
    )
    await waitFor(() =>
      expect(api.recurringControllerFollow).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { transactionId: 't1', cadence: 'monthly' },
        }),
      ),
    )
    await open()
    await user.click(
      await screen.findByRole('button', { name: 'Pas un abonnement' }),
    )
    await waitFor(() =>
      expect(api.recurringControllerFollow).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: { transactionId: 't1', cadence: null },
        }),
      ),
    )
  })

  it('confirms the high-confidence suggestions at once', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Tout confirmer (1)' }),
    )
    await waitFor(() =>
      expect(api.recurringControllerConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ body: { ids: ['s1'] } }),
      ),
    )
    expect(toast.success).toHaveBeenCalledWith('1 élément confirmé')
  })

  it('runs the detection', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Relancer la recherche' }),
    )
    await waitFor(() =>
      expect(api.recurringControllerDetect).toHaveBeenCalledOnce(),
    )
    expect(toast.success).toHaveBeenCalledWith('2 nouvelles suggestions')
  })

  it('edits an item and links to its transactions', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Modifier Streamflix' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('link', { name: 'Tout voir' }),
    ).toHaveAttribute(
      'href',
      '/transactions?month=all&q=Streamflix&account=a0000000-0000-4000-8000-000000000001',
    )
    const button = (label: string | RegExp) =>
      within(dialog).getByRole('button', { name: label })
    const name = within(dialog).getByLabelText('Nom')
    await user.clear(name)
    // No name, nothing to save; the card keeps the item's.
    expect(within(dialog).getByText('Indiquez un nom.')).toBeInTheDocument()
    expect(button('Enregistrer')).toBeDisabled()
    await user.type(name, 'Streamflix Premium')
    // Its card, then its latest charges with the price rise on its line.
    const card = within(dialog).getByRole('region', { name: 'Résumé' })
    expect(text(card.textContent)).toContain('Streamflix Premium')
    expect(text(card.textContent)).toContain('12,99 €/ mois')
    const charges = within(
      within(dialog).getByRole('list', { name: 'Historique' }),
    ).getAllByRole('listitem')
    expect(charges.map((charge) => text(charge.textContent))).toEqual([
      '12 juin12,99 €',
      '12 mai12,99 €',
      '12 avr.12,99 €',
      '12 mars+2,00 €12,99 €',
    ])
    await user.type(within(dialog).getByLabelText('Note'), 'Partagé')
    expect(button(/^Catégorie/)).toHaveTextContent('Abonnements')
    // Its rhythm, its section and its amount have a screen each (#1253).
    await user.click(button(/^Rythme/))
    expect(
      within(dialog).getByRole('radio', { name: /^Chaque mois\s*Détecté/ }),
    ).toBeChecked()
    await user.click(
      within(dialog).getByRole('radio', { name: /^Chaque année/ }),
    )
    await user.click(button('Retour à Streamflix'))
    expect(button(/^Rythme/)).toHaveTextContent('Chaque année')
    await user.click(button(/^Rangé dans/))
    await user.click(within(dialog).getByRole('radio', { name: 'Variable' }))
    expect(button(/^Rangé dans/)).toHaveTextContent('Variable')
    await user.click(button(/^Montant/))
    const amount = within(dialog).getByLabelText('Montant')
    expect(amount).toHaveAttribute('placeholder', '12,99')
    await user.type(amount, '9,99')
    await user.click(button('Retour à Streamflix'))
    // The card follows what is typed, before it is saved.
    expect(
      text(within(dialog).getByRole('region', { name: 'Résumé' }).textContent),
    ).toContain('9,99 €/ an')
    await user.click(button('Enregistrer'))
    await waitFor(() =>
      expect(api.recurringControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'i1' },
          body: {
            name: 'Streamflix Premium',
            categoryId: subscriptions.id,
            isFixedCost: false,
            isSubscription: false,
            amountCents: 999,
            cadence: 'yearly',
            notes: 'Partagé',
          },
        }),
      ),
    )
  })

  describe('cancellation (« Résilier »)', () => {
    /** Clicks the « Annuler » of the latest success toast. */
    function undoLatestToast() {
      const options = toast.success.mock.lastCall?.[1] as {
        action: { label: string; onClick: () => void }
      }
      expect(options.action.label).toBe('Annuler')
      options.action.onClick()
    }

    it('cancels after the next charge, then undoes it from the toast', async () => {
      const user = userEvent.setup()
      renderPage()
      await user.click(
        await screen.findByRole('button', { name: 'Modifier Streamflix' }),
      )
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'Résilier',
        }),
      )
      const sheet = await screen.findByRole('dialog', {
        name: 'Résilier Streamflix',
      })
      // Opens on the day after the next charge (November 11).
      const end = within(sheet).getByRole('button', {
        name: 'FinAprès le 11 nov.',
      })
      expect(
        within(sheet).getByText('Dernier jour compté : 11 nov.'),
      ).toBeVisible()
      // Its choices are a page of the same panel.
      await user.click(end)
      expect(
        within(sheet).getByRole('radio', {
          name: 'Après l’échéance11 nov.',
        }),
      ).toBeChecked()
      await user.click(within(sheet).getByRole('button', { name: 'Retour' }))
      await user.type(within(sheet).getByLabelText('Note'), 'En ligne')
      await user.click(within(sheet).getByRole('button', { name: 'Résilier' }))

      await waitFor(() =>
        expect(api.recurringControllerUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            path: { id: 'i1' },
            body: { endedOn: '2026-11-12', notes: 'En ligne' },
          }),
        ),
      )
      expect(text(toast.success.mock.lastCall?.[0] as string)).toBe(
        'Résilié au 12 nov. · Streamflix',
      )
      undoLatestToast()
      expect(api.recurringControllerUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          path: { id: 'i1' },
          body: { endedOn: null, notes: null },
        }),
      )
    })

    it('takes today or a past date', async () => {
      const user = userEvent.setup()
      renderPage()
      await user.click(
        await screen.findByRole('button', { name: 'Modifier Streamflix' }),
      )
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'Résilier',
        }),
      )
      const sheet = await screen.findByRole('dialog', {
        name: 'Résilier Streamflix',
      })
      await user.click(within(sheet).getByRole('button', { name: /^Fin/ }))
      await user.click(
        within(sheet).getByRole('radio', { name: 'Aujourd’hui' }),
      )
      // A choice goes back to the rows.
      await user.click(
        within(sheet).getByRole('button', { name: 'FinAujourd’hui' }),
      )
      await pickDay(
        user,
        within(sheet).getByLabelText('Un autre jour'),
        '2026-10-01',
      )
      expect(
        within(sheet).getByRole('button', { name: 'Fin1er oct.' }),
      ).toBeInTheDocument()
      expect(within(sheet).getByText(/dès maintenant/)).toBeInTheDocument()
      await user.click(within(sheet).getByRole('button', { name: 'Résilier' }))
      await waitFor(() =>
        expect(api.recurringControllerUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            body: { endedOn: '2026-10-01', notes: null },
          }),
        ),
      )
    })

    it('shows a future end in its section and the timeline', async () => {
      api.recurringControllerList.mockImplementation(() =>
        ok(
          items.map((item) =>
            item.id === 'i1' ? { ...item, endedOn: '2026-11-12' } : item,
          ),
        ),
      )
      renderPage()
      const row = await screen.findByRole('button', {
        name: 'Modifier Streamflix',
      })
      expect(text(row.textContent)).toContain('Résilié · fin le 12 nov.')
      expect(text(row.textContent)).toContain('dans 5 jours')
      expect(screen.queryByText('Résiliés')).toBeNull()
    })

    it('keeps the cancellation proof on the ended item (#948)', async () => {
      const ended = {
        endedOn: '2026-11-30',
        ended: true,
        chargedAfterEnd: null,
      }
      api.recurringControllerList.mockImplementation(() =>
        ok(
          items.map((item) =>
            item.id === 'i1' ? { ...item, ...ended } : item,
          ),
        ),
      )
      vault.fileDocument.mockResolvedValue({ id: 'proof1', duplicate: false })
      vault.unlinkDocument.mockResolvedValue(undefined)
      const user = userEvent.setup()
      renderPage()
      const section = (await screen.findByText('Résiliés')).closest('details')!
      expect(section.textContent).not.toContain('Preuve de résiliation')
      await user.click(section.querySelector('summary')!)
      await user.click(
        within(section).getByRole('button', { name: 'Modifier Streamflix' }),
      )
      const dialog = await screen.findByRole('dialog')
      const letter = new File(['%PDF-1.4 fictif'], 'lettre.pdf', {
        type: 'application/pdf',
      })
      await user.upload(
        within(dialog).getByLabelText('Preuve de résiliation'),
        letter,
      )
      await waitFor(() =>
        expect(vault.fileDocument).toHaveBeenCalledWith({
          kind: 'cancellation',
          title: 'Résiliation Streamflix',
          recurringItemId: 'i1',
          periodStart: '2026-11-30',
          periodEnd: '2026-11-30',
          file: letter,
        }),
      )
      // Its tile replaces the button; ✕ takes it off, kept in the vault.
      await user.click(
        await within(dialog).findByRole('button', {
          name: 'Retirer la preuve de résiliation',
        }),
      )
      await waitFor(() =>
        expect(vault.unlinkDocument).toHaveBeenCalledWith('proof1'),
      )
      expect(
        await within(dialog).findByRole('button', { name: 'Preuve' }),
      ).toBeInTheDocument()
    })

    it('shows a paperclip on an ended item with its proof (#948)', async () => {
      api.recurringControllerList.mockImplementation(() =>
        ok(
          items.map((item) =>
            item.id === 'i1'
              ? {
                  ...item,
                  endedOn: '2026-11-30',
                  ended: true,
                  cancellationProofId: 'proof1',
                }
              : item,
          ),
        ),
      )
      renderPage()
      const section = (await screen.findByText('Résiliés')).closest('details')!
      expect(section.textContent).toContain('Preuve de résiliation')
    })

    it('lists ended items apart, flags a charge after the end, reactivates', async () => {
      const ended = {
        endedOn: '2026-10-13',
        ended: true,
        chargedAfterEnd: '2026-11-04',
        lastSeenDate: '2026-11-04',
      }
      api.recurringControllerList.mockImplementation(() =>
        ok(
          items.map((item) =>
            item.id === 'i1' ? { ...item, ...ended } : item,
          ),
        ),
      )
      const user = userEvent.setup()
      renderPage()
      const section = (await screen.findByText('Résiliés')).closest('details')!
      // Open by itself: a cancellation did not go through.
      expect(section).toHaveAttribute('open')
      expect(text(section.textContent)).toContain('1 résilié')
      expect(text(section.textContent)).toContain('Résilié · fin le 13 oct.')
      expect(text(section.textContent)).toContain(
        'Prélevé après la résiliation (4 nov.)',
      )
      // Out of its usual section.
      expect(
        screen.getAllByRole('button', { name: 'Modifier Streamflix' }),
      ).toHaveLength(1)

      await user.click(
        within(section).getByRole('button', { name: 'Modifier Streamflix' }),
      )
      const dialog = await screen.findByRole('dialog')
      // « Y · Une ligne »: ✎ changes the date; a charge after the end
      // shows its day instead of « Résilié ».
      expect(text(dialog.textContent)).toContain('Résilié · fin le 13 oct.')
      expect(
        within(dialog).getByRole('button', { name: 'Modifier la date' }),
      ).toBeInTheDocument()
      expect(text(dialog.textContent)).toContain('Prélevé le 4 nov.')
      expect(
        within(dialog).queryByRole('button', { name: 'Résilier' }),
      ).toBeNull()
      await user.click(
        within(dialog).getByRole('button', { name: 'Réactiver' }),
      )
      await waitFor(() =>
        expect(api.recurringControllerUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            path: { id: 'i1' },
            body: { endedOn: null },
          }),
        ),
      )
      expect(toast.success).toHaveBeenLastCalledWith(
        'Streamflix réactivé',
        expect.anything(),
      )
      undoLatestToast()
      expect(api.recurringControllerUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ body: { endedOn: '2026-10-13' } }),
      )
    })
  })

  it('lists the latest charges of a variable amount, never as price changes', async () => {
    api.recurringControllerList.mockImplementation(() =>
      ok([
        recurringItem({
          id: 'v1',
          name: 'Énergie test',
          amountType: 'variable',
          typicalAmountCents: 6_095,
          minAmountCents: 4_867,
          maxAmountCents: 9_149,
          nextExpectedDate: '2026-12-03',
          occurrences: [
            { transactionId: 'v1-3', date: '2026-11-03', amountCents: 8_337 },
            { transactionId: 'v1-2', date: '2026-10-03', amountCents: 7_120 },
            { transactionId: 'v1-1', date: '2026-09-03', amountCents: 5_580 },
          ],
        }),
      ]),
    )
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Modifier Énergie test' }),
    )
    const history = within(await screen.findByRole('dialog')).getByRole(
      'list',
      { name: 'Historique' },
    )
    expect(
      within(history)
        .getAllByRole('listitem')
        .map((charge) => text(charge.textContent)),
    ).toEqual(['3 nov.83,37 €', '3 oct.71,20 €', '3 sept.55,80 €'])
  })

  it('looks for recurring series on its own when nothing is found yet', async () => {
    let detected = false
    api.recurringControllerList.mockImplementation(() =>
      ok(detected ? items.filter((item) => item.id === 's1') : []),
    )
    api.recurringControllerSummary.mockImplementation(() =>
      ok(recurringSummary()),
    )
    api.recurringControllerDetect.mockImplementation(() => {
      detected = true
      return ok({ createdCount: 1, updatedCount: 0, removedCount: 0 })
    })
    renderPage()

    await waitFor(() =>
      expect(api.recurringControllerDetect).toHaveBeenCalledTimes(1),
    )
    expect(await screen.findByText('Assureur Exemple')).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith('1 nouvelle suggestion')
  })

  it('says what to do when the automatic analysis finds nothing', async () => {
    api.recurringControllerList.mockImplementation(() => ok([]))
    api.recurringControllerSummary.mockImplementation(() =>
      ok(recurringSummary()),
    )
    api.recurringControllerDetect.mockImplementation(() =>
      ok({ createdCount: 0, updatedCount: 0, removedCount: 0 }),
    )
    renderPage()

    expect(
      await screen.findByText('Pas encore d’abonnement'),
    ).toBeInTheDocument()
    // Once, and quietly.
    expect(api.recurringControllerDetect).toHaveBeenCalledTimes(1)
    expect(toast.success).not.toHaveBeenCalledWith('Aucune nouvelle suggestion')
    expect(
      screen.getByRole('link', { name: 'Importer un relevé' }),
    ).toHaveAttribute('href', expect.stringMatching(/^\/import/))
    expect(
      screen.getByRole('button', { name: 'Relancer la recherche' }),
    ).toBeInTheDocument()
  })
})
