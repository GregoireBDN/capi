import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExpectedRepaymentDto, PayAheadOptionsDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { PayAheadSheet } from './PayAheadSheet'

const api = vi.hoisted(() => ({
  contactsControllerPayAhead: vi.fn(),
  receivablesControllerLinkAdvance: vi.fn(),
  receivablesControllerUnlinkAdvance: vi.fn(),
}))
vi.mock('#/api', () => api)

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

/** Synthetic data only. */
const CAMILLE = 'a0000000-0000-4000-8000-000000000003'
const TRANSFER = 'a0000000-0000-4000-8000-000000000040'
const charge = (
  item: string,
  name: string,
  month: string,
  date: string,
  cents: number,
): ExpectedRepaymentDto => ({
  recurringItemId: item,
  name,
  contactId: CAMILLE,
  contactName: 'Camille',
  accountId: 'a0000000-0000-4000-8000-000000000020',
  expectedCents: cents,
  receivedCents: 0,
  date,
  status: 'expected',
  receivableId: null,
  month,
  categoryColor: null,
  categoryIcon: null,
  advances: [],
})
const FIBRE = 'a0000000-0000-4000-8000-000000000010'
const options: PayAheadOptionsDto = {
  charges: [
    charge(FIBRE, 'Fibre', '2026-12', '2026-12-31', 1500),
    charge(FIBRE, 'Fibre', '2027-01', '2027-01-31', 1500),
  ],
  moneyIn: [
    {
      transactionId: TRANSFER,
      bookingDate: '2026-12-10',
      label: 'VIR CAMILLE FICTIVE',
      amountCents: 2000,
    },
  ],
}

describe('PayAheadSheet (#1070)', () => {
  beforeAll(() => {
    // Radix checkboxes and radios measure themselves.
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })
  beforeEach(() => {
    vi.clearAllMocks()
    api.contactsControllerPayAhead.mockResolvedValue(ok(options))
    api.receivablesControllerLinkAdvance.mockResolvedValue(
      ok({ advances: [], linkedCents: 1500 }),
    )
  })

  it('ticks this month’s charges, picks her transfer and links them', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderWithClient(
      <PayAheadSheet
        contactId={CAMILLE}
        name="Camille"
        open
        onOpenChange={onOpenChange}
      />,
    )
    const pay = await screen.findByRole('button', {
      name: /^Réglé d’avance 15,00\s€$/,
    })
    expect(screen.getByRole('radio', { name: /VIR CAMILLE/ })).toBeChecked()
    await user.click(pay)
    expect(api.receivablesControllerLinkAdvance).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          transactionId: TRANSFER,
          items: [
            { recurringItemId: FIBRE, month: '2026-12', amountCents: 1500 },
          ],
        },
      }),
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('refuses more than the transfer, and « Réglé autrement » goes without one', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PayAheadSheet
        contactId={CAMILLE}
        name="Camille"
        open
        onOpenChange={vi.fn()}
      />,
    )
    const checks = await screen.findAllByRole('checkbox')
    await user.click(checks[1])
    expect(
      screen.getByRole('button', {
        name: /^10,00\s€ de plus que le virement$/,
      }),
    ).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Réglé autrement' }))
    await user.click(
      screen.getByRole('button', { name: /^Réglé d’avance 30,00\s€$/ }),
    )
    const body = api.receivablesControllerLinkAdvance.mock.calls[0][0].body
    expect(body.transactionId).toBeUndefined()
    expect(body.items).toHaveLength(2)
  })
})
