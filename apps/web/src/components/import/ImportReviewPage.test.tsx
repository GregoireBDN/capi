import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportDetailDto, SourceComparisonDto } from '#/api'
import { ImportReviewPage } from './ImportReviewPage'
import {
  account,
  categories,
  ok,
  pendingDetail,
  renderWithClient,
} from './test-fixtures'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  importsControllerFindOne: vi.fn(),
  importsControllerCommit: vi.fn(),
  importsControllerRemove: vi.fn(),
}))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('#/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a {...props} href={to}>
      {children}
    </a>
  ),
}))

const comparison: SourceComparisonDto = {
  months: [
    {
      month: '2026-03',
      both: 30,
      onlyInSource: 6,
      onlyInCapi: 1,
      balanceGapCents: 0,
    },
    {
      month: '2026-02',
      both: 20,
      onlyInSource: 0,
      onlyInCapi: 1,
      balanceGapCents: 1240,
    },
  ],
  onlyInCapi: [
    {
      id: 'op-typed',
      bookingDate: '2026-03-09',
      amountCents: -800,
      label: 'Faux marché',
      origin: 'typed',
      foreign: null,
    },
    {
      id: 'op-file',
      bookingDate: '2026-02-03',
      amountCents: -1240,
      label: 'Fake Shop',
      origin: 'imported',
      foreign: null,
    },
  ],
}

const withComparison = (over: Partial<ImportDetailDto> = {}) => ({
  ...pendingDetail,
  ...over,
  preview: pendingDetail.preview && { ...pendingDetail.preview, comparison },
})

const show = (compared?: boolean) =>
  renderWithClient(
    <ImportReviewPage importId={pendingDetail.id} compared={compared} />,
  )

beforeEach(() => {
  vi.clearAllMocks()
  api.accountsControllerList.mockResolvedValue(ok([account]))
  api.categoriesControllerList.mockResolvedValue(ok(categories))
  api.importsControllerFindOne.mockResolvedValue(ok(withComparison()))
})

describe('an account that changes its source (#1526)', () => {
  it('compares both sides first, and writes nothing', async () => {
    api.importsControllerFindOne.mockResolvedValue(
      ok(
        withComparison({ source: 'bank_connection', fileName: 'Banque test' }),
      ),
    )
    show()
    expect(
      await screen.findByRole('region', { name: '50 opérations en commun' }),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'À vérifier, 2' }))
    const check = screen.getByRole('dialog', { name: 'À vérifier' })
    expect(within(check).getByText('Faux marché')).toBeVisible()
    expect(within(check).getByText(/À la main/)).toBeVisible()
    expect(within(check).getByText('Fake Shop')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Écart de solde, 1' }),
    )
    expect(screen.getByText('Écart de 12,40 €')).toBeVisible()
    expect(screen.getByLabelText('Juste')).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Ajouter les/ })).toBeNull()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Continuer' }),
    )
    expect(navigate).toHaveBeenCalledWith({
      to: '/import/$importId',
      params: { importId: pendingDetail.id },
      search: { compared: true },
    })
    expect(api.importsControllerCommit).not.toHaveBeenCalled()
    expect(api.importsControllerRemove).not.toHaveBeenCalled()
  })

  it('lists what the statement will add', async () => {
    show()
    await userEvent.click(
      await screen.findByRole('button', { name: /À ajouter/ }),
    )
    const added = screen.getByRole('dialog', { name: 'À ajouter' })
    expect(within(added).getByText('Fake Bakery')).toBeVisible()
  })

  it('leads to the usual statement once read', async () => {
    show(true)
    expect(
      await screen.findByRole('button', { name: 'Ajouter les 2 opérations' }),
    ).toBeVisible()
    expect(screen.queryByText('À vérifier')).toBeNull()
  })

  it('opens on the statement when there is nothing to compare', async () => {
    api.importsControllerFindOne.mockResolvedValue(ok(pendingDetail))
    show()
    expect(
      await screen.findByRole('button', { name: 'Ajouter les 2 opérations' }),
    ).toBeVisible()
  })
})
