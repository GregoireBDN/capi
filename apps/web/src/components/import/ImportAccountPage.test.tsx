import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ImportAccountPage } from './ImportAccountPage'
import {
  account,
  committedDetail,
  committedSummary,
  ok,
  pendingDetail,
  renderWithClient,
} from './test-fixtures'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  accountsControllerBalanceHistory: vi.fn(),
  importsControllerList: vi.fn(),
  importsControllerRemove: vi.fn(),
  importsControllerFindOne: vi.fn(),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a {...props} href={to}>
      {children}
    </a>
  ),
}))

function setup() {
  const user = userEvent.setup()
  renderWithClient(
    <ImportAccountPage accountId={account.id} onDocuments={vi.fn()} />,
  )
  return { user }
}

async function openUndo(user: ReturnType<typeof userEvent.setup>) {
  const item = await screen.findByRole('listitem', {
    name: 'Import old-export.csv',
  })
  expect(item).toHaveTextContent(/^1 → 28 févr\.( 2026)?\+12 · 1 marsAnnuler$/)
  await user.click(
    within(item).getByRole('button', {
      name: 'Annuler l’import old-export.csv',
    }),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.accountsControllerList.mockResolvedValue(ok([account]))
  api.importsControllerList.mockResolvedValue(ok([committedSummary]))
  api.accountsControllerBalanceHistory.mockResolvedValue(
    ok({ to: '2026-02-28', gaps: [] }),
  )
})

describe('ImportAccountPage', () => {
  it('is the account’s page, with the way back to Relevés', async () => {
    setup()
    expect(
      await screen.findByRole('heading', { name: 'Compte test' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Retour à Relevés' }),
    ).toHaveAttribute('href', '/import')
  })

  it('shows its months and the missing ones', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-04-10T10:00:00Z'),
    })
    setup()
    const months = within(
      await screen.findByRole('list', { name: 'Mois importés' }),
    ).getAllByRole('img')
    expect(months.map((m) => m.getAttribute('aria-label')).slice(-3)).toEqual([
      'février 2026 : importé',
      'mars 2026 : manquant',
      'avril 2026 : en cours',
    ])
    vi.useRealTimers()
  })

  it('says between which days transactions are missing (#1277)', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-05T10:00:00Z'),
    })
    api.accountsControllerBalanceHistory.mockResolvedValue(
      ok({
        to: '2026-02-28',
        gaps: [
          {
            fromDate: '2026-02-10',
            toDate: '2026-02-14',
            differenceCents: -4_200,
          },
        ],
      }),
    )
    setup()
    const gaps = await screen.findByRole('region', {
      name: 'Écarts de solde de Compte test',
    })
    expect(gaps).toHaveTextContent('1 écart de solde')
    expect(screen.getByText('1 écart')).toBeInTheDocument()
    expect(gaps).toHaveTextContent(/10 févr.* – 14 févr/)
    expect(gaps).toHaveTextContent(/-42,00/)
    vi.useRealTimers()
  })

  it('says « Complet » when no month and no transaction is missing', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-05T10:00:00Z'),
    })
    setup()
    expect(await screen.findByText('Complet')).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('names the missing month beside the calendar’s title', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-04-10T10:00:00Z'),
    })
    setup()
    expect(await screen.findByText('Manque mars')).toBeInTheDocument()
    expect(screen.queryByText('Complet')).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('lists only this account’s imports', async () => {
    api.importsControllerList.mockResolvedValue(
      ok([
        committedSummary,
        {
          ...committedSummary,
          id: 'elsewhere',
          accountId: 'other-account',
          fileName: 'elsewhere.csv',
        },
      ]),
    )
    setup()
    await screen.findByRole('listitem', { name: 'Import old-export.csv' })
    expect(screen.getAllByRole('listitem', { name: /^Import / })).toHaveLength(
      1,
    )
  })

  it('undoes a committed import after confirmation', async () => {
    api.importsControllerFindOne.mockResolvedValue(ok(committedDetail))
    api.importsControllerRemove.mockResolvedValue(
      ok({
        id: committedSummary.id,
        result: 'undone',
        removedTransactions: 12,
        restoredManual: 0,
      }),
    )
    const { user } = setup()

    await openUndo(user)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      '12 opérations ajoutées par « old-export.csv » sur Compte test seront supprimées. Cette action est irréversible.',
    )
    expect(api.importsControllerFindOne).toHaveBeenCalledWith({
      path: { id: committedSummary.id },
      throwOnError: false,
    })
    expect(api.importsControllerRemove).not.toHaveBeenCalled()

    await user.click(
      within(dialog).getByRole('button', { name: 'Annuler l’import' }),
    )

    await waitFor(() =>
      expect(api.importsControllerRemove).toHaveBeenCalledWith({
        path: { id: committedSummary.id },
        throwOnError: false,
      }),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Import annulé : 12 opérations supprimées',
      ),
    )
  })

  it('says what undoing loses and puts back before deleting', async () => {
    api.importsControllerFindOne.mockResolvedValue(
      ok({
        ...committedDetail,
        undo: { editedCount: 4, absorbedManualCount: 2 },
      }),
    )
    api.importsControllerRemove.mockResolvedValue(
      ok({
        id: committedSummary.id,
        result: 'undone',
        removedTransactions: 12,
        restoredManual: 2,
      }),
    )
    const { user } = setup()
    await openUndo(user)
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      'dont 4 modifiées à la main et 2 rapprochées de vos saisies : ces 2 saisies seront remises comme saisies manuelles. Réimporter le fichier ne rendra pas les modifications.',
    )
    await user.click(
      within(dialog).getByRole('button', { name: 'Annuler l’import' }),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Import annulé : 12 supprimées, 2 saisies remises',
      ),
    )
  })

  it('keeps the import when the dialog is dismissed', async () => {
    api.importsControllerFindOne.mockResolvedValue(ok(committedDetail))
    const { user } = setup()
    await openUndo(user)
    await user.click(await screen.findByRole('button', { name: 'Conserver' }))
    await waitFor(() =>
      expect(
        screen.queryByText('Annuler cet import ?'),
      ).not.toBeInTheDocument(),
    )
    expect(
      screen.getByRole('listitem', { name: 'Import old-export.csv' }),
    ).toBeInTheDocument()
    expect(api.importsControllerRemove).not.toHaveBeenCalled()
  })

  it('resumes a pending import on its own page', async () => {
    api.importsControllerList.mockResolvedValue(
      ok([
        { ...pendingDetail, alreadyImported: undefined, preview: undefined },
      ]),
    )
    api.importsControllerFindOne.mockResolvedValue(ok(pendingDetail))
    const { user } = setup()
    const item = await screen.findByRole('group', {
      name: 'Aperçu en attente export-test.csv',
    })
    expect(item).toHaveTextContent('En attente')
    await user.click(within(item).getByRole('button', { name: 'Reprendre' }))
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/import/$importId',
        params: { importId: pendingDetail.id },
      }),
    )
  })
})
