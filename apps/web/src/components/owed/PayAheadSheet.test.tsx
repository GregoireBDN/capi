import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type {
  ContactOwedDto,
  ExpectedRepaymentDto,
  PayAheadOptionsDto,
  ReceivableDto,
} from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { PayAheadSheet } from './PayAheadSheet'

const api = vi.hoisted(() => ({
  contactsControllerContactOwed: vi.fn(),
  contactsControllerPayAhead: vi.fn(),
  receivablesControllerLinkAdvance: vi.fn(),
  receivablesControllerUnlinkAdvance: vi.fn(),
}))
vi.mock('#/api', () => api)

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const image = vi.hoisted(() => ({
  drawRecap: vi.fn(() => Promise.resolve([new Blob(['png'])])),
  shareFiles: vi.fn(() => Promise.resolve()),
}))
vi.mock('./recap-image', () => image)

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

const item = (
  id: string,
  label: string,
  date: string,
  amountCents: number,
  leftCents: number,
) =>
  ({
    id,
    label,
    bookingDate: date,
    amountCents,
    leftCents,
    repaidCents: amountCents - leftCents,
    payments:
      amountCents > leftCents
        ? [
            {
              id: `${id}-p`,
              transactionId: TRANSFER,
              amountCents: amountCents - leftCents,
              paidOn: '2026-12-09',
              label: 'VIR CAMILLE FICTIVE',
            },
          ]
        : [],
    category: null,
  }) as ReceivableDto
/** She owes 60 € (loyer share, 10 € already repaid); I owe her 15 €. */
const detail = {
  owedToMe: {
    open: [item('r1', 'Loyer', '2026-12-08', 7000, 6000)],
    history: [],
  },
  iOwe: {
    open: [item('r2', 'Salle de sport', '2026-12-01', 1500, 1500)],
    history: [],
  },
} as unknown as ContactOwedDto

describe('PayAheadSheet (#1070, #1178)', () => {
  beforeAll(() => {
    // jsdom draws nothing: the start row scrolls itself into view.
    Element.prototype.scrollIntoView = vi.fn()
    // Radix checkboxes and radios measure themselves.
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  beforeEach(() => {
    // The refund is about the current month: December 2026.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-19T10:00:00Z'))
    vi.clearAllMocks()
    api.contactsControllerContactOwed.mockResolvedValue(ok(detail))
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
    await user.click(await screen.findByRole('button', { name: 'Déjà viré ?' }))
    const pay = screen.getByRole('button', {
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
    await user.click(await screen.findByRole('button', { name: 'Déjà viré ?' }))
    await user.click(screen.getByRole('button', { name: /^Le 31 déc\./ }))
    await user.click(screen.getAllByRole('checkbox')[1])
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

  it('says what she owes at the month’s end, by period, and sends it in its own step', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PayAheadSheet
        contactId={CAMILLE}
        name="Camille"
        open
        onOpenChange={vi.fn()}
      />,
    )
    // 60 − 15 + 15 (Fibre in December, ticked by default) = 60 €.
    expect(
      await screen.findByRole('button', { name: 'Envoyer à Camille' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: /^Camille vous doit 60,00\s€$/ }),
    ).toBeInTheDocument()
    // December: Loyer 70 − gym 15 − her 10 € transfer.
    const month = screen.getByRole('button', { name: /^En décembre.*\+45\s€/ })
    // Folded until opened (#1213).
    expect(screen.queryAllByRole('checkbox')).toEqual([])
    await user.click(month)
    expect(screen.getByText('Déjà remboursé')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Le 31 déc\./ }))
    const [december, january] = screen.getAllByRole('checkbox')
    expect(december).toHaveAttribute('aria-checked', 'true')
    expect(january).toHaveAttribute('aria-checked', 'false')
    await user.click(december)
    expect(
      screen.getByRole('region', { name: /^Camille vous doit 45,00\s€$/ }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Envoyer à Camille' }))
    expect(screen.getByText('Ce que Camille verra')).toBeInTheDocument()
    const share = await vi.waitFor(() => {
      const button = screen.getByRole('button', { name: /Partager l’image/ })
      expect(button).toBeEnabled()
      return button
    })
    expect(image.drawRecap).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: 'Décembre 2026' }),
    )
    await user.click(share)
    expect(image.shareFiles).toHaveBeenCalledWith([expect.any(File)])
  })

  it('details the picture from a day the owner picks, the total unchanged (#1213)', async () => {
    const user = userEvent.setup()
    renderWithClient(
      <PayAheadSheet
        contactId={CAMILLE}
        name="Camille"
        open
        onOpenChange={vi.fn()}
      />,
    )
    await user.click(
      await screen.findByRole('button', { name: 'Envoyer à Camille' }),
    )
    await user.click(screen.getByRole('radio', { name: 'Une date' }))
    await user.click(screen.getByRole('button', { name: /Loyer/ }))
    expect(
      screen.getByRole('button', { name: /À partir du 8 déc\./ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Le total reste 60,00\s€/)).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(image.drawRecap).toHaveBeenLastCalledWith(
        expect.objectContaining({ period: 'Depuis le 8 déc.' }),
      ),
    )
  })

  it('keeps what was left before the month in one panel', async () => {
    vi.setSystemTime(new Date('2027-01-05T10:00:00Z'))
    const user = userEvent.setup()
    renderWithClient(
      <PayAheadSheet
        contactId={CAMILLE}
        name="Camille"
        open
        onOpenChange={vi.fn()}
      />,
    )
    expect(
      await screen.findByRole('button', { name: 'Envoyer à Camille' }),
    ).toBeInTheDocument()
    const before = screen.getByRole('button', { name: /^Avant janvier/ })
    expect(before).toHaveTextContent(/\+45\s€/)
    await user.click(before)
    expect(screen.getByText('Loyer')).toBeInTheDocument()
    expect(screen.getByText('Salle de sport')).toBeInTheDocument()
  })
})
