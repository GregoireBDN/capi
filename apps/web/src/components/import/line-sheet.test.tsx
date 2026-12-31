import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportPreviewRowDto } from '#/api'
import { ImportReviewPage } from './ImportReviewPage'
import {
  account,
  categories,
  ok,
  pendingDetail,
  previewRows,
  renderWithClient,
} from './test-fixtures'

/** What Capi asks of the new lines, and the panel of a line (#1833). */

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  contactsControllerList: vi.fn(),
  importsControllerFindOne: vi.fn(),
  importsControllerCommit: vi.fn(),
  importsControllerRemove: vi.fn(),
  transferOptionsControllerOptions: vi.fn(),
}))

vi.mock('#/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a {...props} href={to}>
      {children}
    </a>
  ),
}))

const [bakery, pay] = previewRows
const music: ImportPreviewRowDto = {
  ...bakery,
  guess: { repayment: null, subscription: 'monthly' },
}
const camille: ImportPreviewRowDto = {
  ...pay,
  rawLabel: 'VIR FAKE CAMILLE',
  amountCents: 3_200,
  guess: {
    repayment: {
      contactId: 'camille',
      contactName: 'Camille',
      links: [{ receivableId: 'r1', amountCents: 3_200, label: 'Fake Zinc' }],
    },
    subscription: null,
  },
}

const show = (rows: ImportPreviewRowDto[]) => {
  api.importsControllerFindOne.mockResolvedValue(
    ok({ ...pendingDetail, preview: { ...pendingDetail.preview!, rows } }),
  )
  renderWithClient(<ImportReviewPage importId={pendingDetail.id} />)
}

/** The `rowEdits` « Ajouter » sends. */
async function sent(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /^Ajouter/ }))
  await waitFor(() => expect(api.importsControllerCommit).toHaveBeenCalled())
  return api.importsControllerCommit.mock.calls[0][0].body
}

beforeEach(() => {
  vi.clearAllMocks()
  api.accountsControllerList.mockResolvedValue(
    ok([
      account,
      { ...account, id: 'livret', name: 'Livret', type: 'savings' },
    ]),
  )
  api.categoriesControllerList.mockResolvedValue(
    ok([
      ...categories,
      {
        ...categories[0],
        id: 'cat-saved',
        slug: 'savings_transfer',
        name: 'Épargne',
        kind: 'transfer',
      },
    ]),
  )
  api.contactsControllerList.mockResolvedValue(
    ok([{ id: 'camille', name: 'Camille', archivedAt: null }]),
  )
  api.importsControllerCommit.mockResolvedValue(
    ok({ ...pendingDetail, status: 'committed', preview: null }),
  )
})

describe('what Capi thinks the new lines are', () => {
  it('asks, and sends each « Oui » with the statement', async () => {
    const user = userEvent.setup()
    show([music, camille])
    const pile = await screen.findByRole('region', { name: 'À décider' })
    expect(await within(pile).findByText('Un abonnement ?')).toBeVisible()
    await user.click(within(pile).getByRole('button', { name: 'Oui' }))
    expect(within(pile).getByText('Camille')).toBeVisible()
    expect(within(pile).getByText('Rembourse Fake Zinc ?')).toBeVisible()
    await user.click(within(pile).getByRole('button', { name: 'Oui' }))
    expect(within(pile).getByText('C’est décidé')).toBeVisible()

    await user.click(screen.getByRole('button', { name: /^Nouvelles/ }))
    expect(screen.getByText('Abonnement')).toBeVisible()
    expect(screen.getByText('Remboursement')).toBeVisible()
    expect((await sent(user)).rowEdits).toEqual([
      { rowIndex: 0, recurringCadence: 'monthly' },
      { rowIndex: 1, repays: [{ receivableId: 'r1', amountCents: 3_200 }] },
    ])
  })

  it('opens the line’s panel on « Autre », which answers once kept', async () => {
    const user = userEvent.setup()
    show([music])
    const pile = await screen.findByRole('region', { name: 'À décider' })
    await user.click(await within(pile).findByRole('button', { name: 'Autre' }))
    await user.keyboard('{Escape}')
    expect(within(pile).getByText('Un abonnement ?')).toBeVisible()

    await user.click(within(pile).getByRole('button', { name: 'Autre' }))
    await user.click(await screen.findByLabelText('Exceptionnelle'))
    await user.click(screen.getByRole('button', { name: 'C’est bon' }))
    expect(await within(pile).findByText('C’est décidé')).toBeVisible()
    expect((await sent(user)).rowEdits).toEqual([
      { rowIndex: 0, changes: { isOneOff: true } },
    ])
  })
})

describe('the panel of a new line', () => {
  it('shares a purchase', async () => {
    const user = userEvent.setup()
    show([bakery])
    await user.click(await screen.findByRole('button', { name: /^Nouvelles/ }))
    await user.click(screen.getByRole('button', { name: /^Préciser/ }))
    await user.click(await screen.findByRole('button', { name: 'Partagée' }))
    await user.click(await screen.findByRole('button', { name: /Camille/ }))
    await user.click(screen.getByRole('button', { name: /Retour/ }))
    expect(
      await screen.findByRole('button', { name: /^Partagée\s*Camille/ }),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'C’est bon' }))
    expect((await sent(user)).rowEdits).toEqual([
      {
        rowIndex: 0,
        shares: { shares: [{ contactId: 'camille', amountCents: 625 }] },
      },
    ])
  })

  it('says a purchase paid back over its categories (#1834)', async () => {
    const user = userEvent.setup()
    show([pay])
    await user.click(await screen.findByRole('button', { name: /^Nouvelles/ }))
    await user.click(screen.getByRole('button', { name: /^Préciser/ }))
    await user.click(await screen.findByRole('button', { name: /^Catégorie/ }))
    // Money in: a revenue, a refund or a move, never a « Dépense ».
    expect(screen.queryByRole('radio', { name: 'Dépense' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Remboursement' }))
    await user.click(screen.getByRole('radio', { name: categories[0].name }))
    await user.click(screen.getByRole('button', { name: 'C’est bon' }))
    expect(await sent(user)).toMatchObject({
      categoryOverrides: [{ rowIndex: 1, categoryId: categories[0].id }],
    })
  })

  it('files a move under the other account’s own category', async () => {
    const user = userEvent.setup()
    show([bakery])
    await user.click(await screen.findByRole('button', { name: /^Nouvelles/ }))
    await user.click(screen.getByRole('button', { name: /^Préciser/ }))
    await user.click(
      await screen.findByRole('button', { name: 'Vers un autre compte' }),
    )
    await user.click(await screen.findByRole('radio', { name: 'Livret' }))
    expect(
      await screen.findByRole('button', { name: /^Catégorie\s*Épargne/ }),
    ).toBeVisible()
    // Neither shared nor a subscription any more.
    expect(screen.queryByRole('button', { name: /^Partagée/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'C’est bon' }))
    expect(await sent(user)).toMatchObject({
      categoryOverrides: [{ rowIndex: 0, categoryId: 'cat-saved' }],
      rowEdits: [{ rowIndex: 0, changes: { counterpartAccountId: 'livret' } }],
    })
  })
})
