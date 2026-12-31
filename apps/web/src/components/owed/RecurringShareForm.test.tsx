import { Sheet, SheetContent } from '@capi/ui'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecurringItemDto, SharedCategoryDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { recurringItem } from '#/components/subscriptions/test-fixtures'
import { RecurringShareFormIfOn } from './RecurringShareForm'

const api = vi.hoisted(() => ({
  contactsControllerList: vi.fn(),
  categorySharesControllerList: vi.fn(),
  owedLinksControllerSetRecurringShare: vi.fn(),
  owedLinksControllerClearRecurringShare: vi.fn(),
  recurringControllerUpdate: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))

/** Synthetic data only: 60 € of energy a month, Camille usually has 40 %. */
const CAMILLE = 'a0000000-0000-4000-8000-000000000001'
const ENERGY = 'c0000000-0000-4000-8000-000000000001'
const item = (overrides: Partial<RecurringItemDto> = {}) =>
  recurringItem({
    id: 'r1',
    name: 'Énergie Exemple',
    categoryId: ENERGY,
    typicalAmountCents: 6_000,
    ...overrides,
  })
const energyShared: SharedCategoryDto = {
  category: { id: ENERGY, name: 'Énergie', color: null, icon: null },
  parts: [
    {
      contactId: CAMILLE,
      contactName: 'Camille',
      bps: 5_000,
      usual: false,
      from: '2026-01-01',
    },
  ],
  ownBps: 5_000,
}
const ownShare = {
  contactId: CAMILLE,
  contactName: 'Camille',
  bps: 3_000,
  amountCents: null,
  from: '2026-02-01',
}

function open(of: RecurringItemDto) {
  const onDone = vi.fn()
  renderWithClient(
    <Sheet open>
      <SheetContent>
        <RecurringShareFormIfOn item={of} onDone={onDone} />
      </SheetContent>
    </Sheet>,
  )
  return { user: userEvent.setup(), onDone }
}
const bar = (name: RegExp) => screen.findByRole('img', { name })
const save = () => screen.getByRole('button', { name: 'Enregistrer' })

describe('« Partager » of a subscription (#1879)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.contactsControllerList.mockResolvedValue(
      ok([
        {
          id: CAMILLE,
          name: 'Camille',
          archivedAt: null,
          usualShareBps: 4_000,
        },
      ]),
    )
    api.categorySharesControllerList.mockResolvedValue(ok([]))
    api.owedLinksControllerSetRecurringShare.mockResolvedValue(ok(ownShare))
    api.owedLinksControllerClearRecurringShare.mockResolvedValue(ok(undefined))
    api.recurringControllerUpdate.mockResolvedValue(ok(item()))
  })

  it('starts from their usual part, 5 % a tap', async () => {
    const { user, onDone } = open(item())
    expect(save()).toBeDisabled()
    await user.click(await screen.findByRole('radio', { name: 'Camille' }))
    await bar(/^Toi 36,00.€, Camille 24,00.€$/)
    await user.click(screen.getByRole('button', { name: /^Plus 5.% pour Camille/ }))
    await bar(/^Toi 33,00.€, Camille 27,00.€$/)
    await user.click(save())
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(
      api.owedLinksControllerSetRecurringShare.mock.calls[0][0],
    ).toMatchObject({
      path: { id: 'r1' },
      body: { contactId: CAMILLE, bps: 4_500 },
    })
  })

  it('stops the share of one shared on its own', async () => {
    const { user, onDone } = open(item({ share: ownShare }))
    await bar(/^Toi 42,00.€, Camille 18,00.€$/)
    await user.click(screen.getByRole('button', { name: 'Ne plus partager' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.owedLinksControllerClearRecurringShare).toHaveBeenCalled()
    expect(api.recurringControllerUpdate).not.toHaveBeenCalled()
  })

  it('keeps one for oneself when its category is shared', async () => {
    api.categorySharesControllerList.mockResolvedValue(ok([energyShared]))
    const { user, onDone } = open(item())
    await bar(/^Toi 30,00.€, Camille 30,00.€$/)
    expect(save()).toBeDisabled()
    await user.click(screen.getByRole('switch', { name: 'Juste pour moi' }))
    await bar(/^Toi 60,00.€$/)
    await user.click(save())
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.recurringControllerUpdate.mock.calls[0][0]).toMatchObject({
      path: { id: 'r1' },
      body: { justForMe: true },
    })
  })

  it('goes back to its category once nobody is chosen', async () => {
    api.categorySharesControllerList.mockResolvedValue(ok([energyShared]))
    const { user } = open(item({ share: ownShare }))
    const camille = await screen.findByRole('button', { name: 'Camille' })
    await waitFor(() =>
      expect(screen.getByText('Partager autrement, avec qui ?')).toBeVisible(),
    )
    await user.click(camille)
    await bar(/^Toi 30,00.€, Camille 30,00.€$/)
    await user.click(save())
    await waitFor(() =>
      expect(api.owedLinksControllerClearRecurringShare).toHaveBeenCalled(),
    )
  })
})
