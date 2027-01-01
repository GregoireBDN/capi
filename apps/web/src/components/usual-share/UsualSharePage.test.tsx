import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CategoryDto,
  ContactDto,
  SharedCategoryDto,
} from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { recurringItem } from '#/components/subscriptions/test-fixtures'
import { SharedMarks } from './SharedMarks'
import { UsualSharePage } from './UsualSharePage'

const api = vi.hoisted(() => ({
  contactsControllerList: vi.fn(),
  contactsControllerContactOwed: vi.fn(),
  contactChargesControllerStop: vi.fn(),
  categoriesControllerList: vi.fn(),
  categorySharesControllerList: vi.fn(),
  categorySharesControllerShare: vi.fn(),
  recurringControllerList: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))

/** Synthetic data only. */
const CAMILLE = 'a0000000-0000-4000-8000-000000000001'
const camille = {
  id: CAMILLE,
  name: 'Camille',
  archivedAt: null,
  usualShareBps: 4_000,
} as ContactDto
const category = (id: string, name: string) =>
  ({ id, slug: id, name, kind: 'expense', archivedAt: null }) as CategoryDto
const GROCERIES = category('groceries', 'Courses')
const ENERGY = category('energy', 'Énergie')
const groceriesShared: SharedCategoryDto = {
  category: { id: 'groceries', name: 'Courses', color: null, icon: null },
  parts: [
    {
      contactId: CAMILLE,
      contactName: 'Camille',
      bps: 4_000,
      from: '2026-12-01',
    },
  ],
  ownBps: 6_000,
}
const gym = {
  recurringItemId: null,
  contactChargeId: 'charge-1',
  startsOn: null,
  dayOfMonth: 5,
  name: 'Salle de sport',
  direction: 'credit',
  categoryColor: null,
  monthlyCents: 1_500,
  share: null,
}

async function open() {
  renderWithClient(<UsualSharePage contactId={CAMILLE} />)
  await screen.findByRole('list', { name: 'Catégories partagées' })
  return userEvent.setup()
}
const sentParts = () => api.categorySharesControllerShare.mock.calls[0][0]

describe('« Partage habituel » of someone (#1879)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.contactsControllerList.mockResolvedValue(ok([camille]))
    api.contactsControllerContactOwed.mockResolvedValue(
      ok({ sharedItems: [gym] }),
    )
    api.contactChargesControllerStop.mockResolvedValue(ok({ id: 'charge-1' }))
    api.categoriesControllerList.mockResolvedValue(ok([GROCERIES, ENERGY]))
    api.categorySharesControllerList.mockResolvedValue(ok([groceriesShared]))
    api.categorySharesControllerShare.mockResolvedValue(ok([groceriesShared]))
    api.recurringControllerList.mockResolvedValue(
      ok([
        recurringItem({
          name: 'Loyer Exemple',
          typicalAmountCents: 80_000,
          share: {
            contactId: CAMILLE,
            contactName: 'Camille',
            bps: null,
            amountCents: 28_000,
            from: '2026-01-01',
          },
        }),
      ]),
    )
  })

  it('says each split, never an amount', async () => {
    await open()
    expect(screen.getByRole('button', { name: /Courses/ })).toHaveTextContent(
      '60-40',
    )
    expect(
      await screen.findByRole('button', { name: /Loyer Exemple/ }),
    ).toHaveTextContent('65-35')
    expect(document.body.textContent).not.toContain('€')
  })

  it('stops a charge they pay every month (#1027)', async () => {
    const user = await open()
    const charge = await screen.findByRole('button', {
      name: /Salle de sport/,
    })
    expect(charge).toHaveTextContent('le 5')
    await user.click(charge)
    await user.click(await screen.findByRole('button', { name: 'Arrêter' }))
    await waitFor(() =>
      expect(api.contactChargesControllerStop.mock.calls[0][0]).toMatchObject({
        path: { id: 'charge-1' },
      }),
    )
  })

  it('adds a category at the last part set with them', async () => {
    const user = await open()
    await user.click(
      screen.getByRole('button', { name: 'Partager une catégorie' }),
    )
    // The one already theirs is not offered again.
    const picker = await screen.findByRole('dialog')
    expect(within(picker).queryByText('Courses')).toBeNull()
    await user.click(within(picker).getByText('Énergie'))
    await user.click(await screen.findByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.categorySharesControllerShare).toHaveBeenCalled(),
    )
    expect(sentParts()).toMatchObject({
      path: { categoryId: 'energy' },
      body: { parts: [{ contactId: CAMILLE, bps: 4_000 }] },
    })
  })

  it('stops sharing a category', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: /Courses/ }))
    await user.click(
      await screen.findByRole('button', { name: 'Ne plus partager' }),
    )
    await waitFor(() =>
      expect(sentParts()).toMatchObject({
        path: { categoryId: 'groceries' },
        body: { parts: [] },
      }),
    )
  })

  it('names what is shared with someone, without one split for all', async () => {
    renderWithClient(<SharedMarks contactId={CAMILLE} />)
    await waitFor(() =>
      expect(
        screen.getByRole('img', { name: 'Courses, Loyer Exemple' }),
      ).not.toHaveTextContent('60-40'),
    )
  })
})
