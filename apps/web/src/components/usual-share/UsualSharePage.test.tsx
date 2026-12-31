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
import { UsualSharePage } from './UsualSharePage'

const api = vi.hoisted(() => ({
  contactsControllerList: vi.fn(),
  contactsControllerUpdate: vi.fn(),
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
      usual: true,
      from: '2026-12-01',
    },
  ],
  ownBps: 6_000,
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
    api.contactsControllerUpdate.mockResolvedValue(ok(camille))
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

  it('saves the usual part as it is tapped', async () => {
    const user = await open()
    await user.click(
      screen.getByRole('button', { name: /^Plus 5.% pour Camille/ }),
    )
    await waitFor(() =>
      expect(api.contactsControllerUpdate.mock.calls[0][0]).toMatchObject({
        path: { id: CAMILLE },
        body: { usualShareBps: 4_500 },
      }),
    )
  })

  it('adds a category at their usual part, which it then follows', async () => {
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
      body: { parts: [{ contactId: CAMILLE, bps: null }] },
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
})
