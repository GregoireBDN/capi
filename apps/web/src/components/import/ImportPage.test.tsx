import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { categoryField, pickCategory } from '#/test/category-picker'
import { PRIVACY_FACTS } from '#/components/privacy/privacy-facts'
import { ImportPage } from './ImportPage'
import { addDocuments, DocumentsPage, FilingPage } from '#/components/filing'
import { dropDocuments } from '#/components/filing/filing-run'
import { NextStepsPage } from './NextStepsPage'
import { ImportReviewPage } from './ImportReviewPage'
import { resetImportRun } from './import-run'
import { AI_WORDS, AssistantOff } from '#/test/assistant-off'
import {
  account,
  categories,
  committedSummary,
  fail,
  networkFailure,
  ok,
  pendingDetail,
  renderWithClient,
} from './test-fixtures'
import { pickDay } from '#/test/date-field'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  bankSyncControllerSync: vi.fn(),
  coverageControllerStatements: vi.fn(),
  accountsControllerCreate: vi.fn(),
  accountsControllerBalanceHistory: vi.fn(),
  categoriesControllerList: vi.fn(),
  importsControllerList: vi.fn(),
  importsControllerPreview: vi.fn(),
  importsControllerIdentify: vi.fn(),
  payslipsControllerRead: vi.fn(),
  documentsControllerFile: vi.fn(),
  importsControllerCommit: vi.fn(),
  importsControllerRemove: vi.fn(),
  importsControllerFindOne: vi.fn(),
  importsControllerFixLine: vi.fn(),
  importsControllerUnfixLine: vi.fn(),
  importProfilesControllerList: vi.fn(),
  importProfilesControllerInspect: vi.fn(),
  importProfilesControllerCreate: vi.fn(),
  importProfilesControllerRemove: vi.fn(),
  importProfilesControllerUpdate: vi.fn(),
  profileControllerMarkPrivacyNoticeSeen: vi.fn(),
}))
/** Signed-in user: none by default (the notice of #670 never opens). */
const auth = vi.hoisted(() => ({
  user: null as null | {
    role: 'admin' | 'user'
    privacyNoticeSeenAt: string | null
  },
  refresh: vi.fn(),
}))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => auth }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('#/api', () => api)
vi.mock('#/components/documents/queries', () => ({
  fileDocument: (body: unknown) =>
    api
      .documentsControllerFile({ body, throwOnError: false })
      .then((result: { data: unknown }) => result.data),
  documentErrorMessage: () => 'Erreur',
  afterVaultChanged: () => Promise.resolve(),
}))
vi.mock('#/components/documents/PdfViewer', () => ({
  PdfCover: () => null,
  PdfViewer: () => null,
}))
vi.mock('sonner', () => ({ toast }))
/** Where the router is: Relevés, a page of it, or one statement's page. */
const nav = vi.hoisted(() => ({
  importId: null as string | null,
  listeners: new Set<() => void>(),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate:
    () =>
    ({ to, params }: { to: string; params?: { importId?: string } }) => {
      nav.importId =
        to === '/import/$importId'
          ? (params?.importId ?? null)
          : ({
              '/import/next': 'next',
              '/import/documents': 'documents',
              '/import/filing': 'filing',
            }[to] ?? null)
      nav.listeners.forEach((listener) => listener())
      return Promise.resolve()
    },
  Link: ({
    to,
    params,
    search,
    children,
    ...props
  }: {
    to: string
    params?: { accountId?: string }
    search?: Record<string, string | boolean>
    children: ReactNode
  }) => (
    <a
      {...props}
      href={
        search
          ? `${to}?${new URLSearchParams(Object.entries(search).map(([k, v]) => [k, String(v)]))}`
          : to.replace('$accountId', params?.accountId ?? '')
      }
    >
      {children}
    </a>
  ),
}))

function csv(name = 'export.csv', type = 'text/csv') {
  return new File(['Date;Date de valeur;Débit;Crédit;Libellé;Solde'], name, {
    type,
  })
}

/** Relevés and the page of the statement it opens, as the router shows them. */
function Flow({ accountId }: { accountId?: string }) {
  const importId = useSyncExternalStore(
    (listener) => {
      nav.listeners.add(listener)
      return () => nav.listeners.delete(listener)
    },
    () => nav.importId,
  )
  if (importId === 'next') return <NextStepsPage />
  if (importId === 'documents') return <DocumentsPage />
  if (importId === 'filing') return <FilingPage />
  return importId ? (
    <ImportReviewPage key={importId} importId={importId} />
  ) : (
    <ImportPage
      accountId={accountId}
      onDocuments={(files, picked) => {
        nav.importId =
          addDocuments(files, picked) === 'list' ? 'documents' : 'filing'
        nav.listeners.forEach((listener) => listener())
      }}
    />
  )
}

function setup({
  assistant = true,
  accountId,
}: { assistant?: boolean; accountId?: string } = {}) {
  const user = userEvent.setup({ applyAccept: false })
  renderWithClient(
    assistant ? (
      <Flow accountId={accountId} />
    ) : (
      <AssistantOff>
        <Flow />
      </AssistantOff>
    ),
  )
  return { user }
}

async function uploadPreview(user: ReturnType<typeof userEvent.setup>) {
  api.importsControllerPreview.mockResolvedValue(ok(pendingDetail))
  await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
  return screen.findByRole('region', { name: 'Opérations du relevé' })
}

/** A line of the file in the preview (fixture rows are lines 2 to 5). */
function lineEl(lineNumber: number) {
  return screen.getByTestId(`line-${lineNumber}`)
}

beforeEach(() => {
  vi.clearAllMocks()
  nav.importId = null
  resetImportRun()
  dropDocuments()
  auth.user = null
  api.accountsControllerList.mockResolvedValue(ok([account]))
  api.categoriesControllerList.mockResolvedValue(ok(categories))
  api.importsControllerList.mockResolvedValue(ok([]))
  api.importProfilesControllerList.mockResolvedValue(ok([]))
  api.bankConnectionsControllerList.mockResolvedValue(
    ok({ available: false, connections: [] }),
  )
  api.accountsControllerBalanceHistory.mockResolvedValue(
    ok({ to: '2026-02-28', gaps: [] }),
  )
  api.coverageControllerStatements.mockResolvedValue(
    ok({ lastOperation: null, months: [] }),
  )
})

describe('ImportPage — first account', () => {
  it('creates the first transactional account, then offers the upload', async () => {
    api.accountsControllerList.mockResolvedValueOnce(ok([]))
    api.accountsControllerCreate.mockResolvedValue(ok(account))
    const { user } = setup()

    const name = await screen.findByLabelText('Nom du compte')
    expect(screen.getByLabelText('Banque')).toHaveValue('CIC')
    await user.clear(name)
    await user.type(name, 'Livret test')
    await user.selectOptions(screen.getByLabelText('Type'), 'savings')
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }))

    await waitFor(() =>
      expect(api.accountsControllerCreate).toHaveBeenCalledWith({
        body: { name: 'Livret test', type: 'savings', institution: 'CIC' },
        throwOnError: false,
      }),
    )
    expect(
      await screen.findByLabelText('Fichier CSV ou PDF'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ajouter un relevé' }),
    ).toBeVisible()
  })

  it('ignores investment accounts', async () => {
    api.accountsControllerList.mockResolvedValue(
      ok([{ ...account, id: 'pea', type: 'brokerage', name: 'PEA test' }]),
    )
    setup()
    expect(
      await screen.findByText('Créez votre premier compte'),
    ).toBeInTheDocument()
  })
})

describe('ImportPage — a bank can be connected', () => {
  it('keeps « Où trouver mon fichier ? » in sight, over the file it opens (#1594)', async () => {
    api.bankConnectionsControllerList.mockResolvedValue(
      ok({ available: true, connections: [] }),
    )
    const { user } = setup()

    await user.click(
      await screen.findByRole('button', { name: 'Où trouver mon fichier ?' }),
    )

    expect(await screen.findByRole('dialog')).toBeVisible()
    expect(screen.getByLabelText('Fichier CSV ou PDF')).toBeInTheDocument()
  })
})

describe("ImportPage — testers' notice before a first import (#670)", () => {
  const notice = () => screen.findByRole('dialog', { name: 'Avant d’importer' })

  it('shows the notice to a friend with no import, dated on « J’ai compris »', async () => {
    auth.user = { role: 'user', privacyNoticeSeenAt: null }
    api.profileControllerMarkPrivacyNoticeSeen.mockResolvedValue(ok({}))
    const { user } = setup()

    const sheet = await notice()
    expect(
      within(sheet).getByRole('list', { name: 'Vos données' }),
    ).toBeVisible()
    // A few words per row; the whole notice is one tap away.
    expect(within(sheet).getByText(PRIVACY_FACTS[2].brief)).toBeVisible()
    expect(
      within(sheet).getByRole('link', { name: 'Tout lire' }),
    ).toHaveAttribute('href', '/settings/privacy')
    await user.click(
      within(sheet).getByRole('button', { name: 'J’ai compris' }),
    )

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(api.profileControllerMarkPrivacyNoticeSeen).toHaveBeenCalledOnce()
    expect(auth.refresh).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Fichier CSV ou PDF')).toBeInTheDocument()
  })

  it('hides it for this visit only when closed without « J’ai compris »', async () => {
    auth.user = { role: 'user', privacyNoticeSeenAt: null }
    const { user } = setup()
    await notice()
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(api.profileControllerMarkPrivacyNoticeSeen).not.toHaveBeenCalled()
  })

  it.each([
    ['the admin', { role: 'admin', privacyNoticeSeenAt: null }, []],
    [
      'a friend who read it',
      { role: 'user', privacyNoticeSeenAt: '2026-12-01T10:00:00Z' },
      [],
    ],
    [
      'a friend who already imported',
      { role: 'user', privacyNoticeSeenAt: null },
      [committedSummary],
    ],
  ] as const)('never shows it to %s', async (_, who, imports) => {
    auth.user = { ...who }
    api.importsControllerList.mockResolvedValue(ok([...imports]))
    setup()
    expect(
      await screen.findByLabelText('Fichier CSV ou PDF'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('ImportPage — upload errors', () => {
  it('reads the file again in place once the network is back (#1888)', async () => {
    api.importsControllerPreview
      .mockResolvedValueOnce(networkFailure())
      .mockResolvedValueOnce(ok(pendingDetail))
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
    await user.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(
      await screen.findByRole('region', { name: 'Opérations du relevé' }),
    ).toBeVisible()
  })

  it('a file Capi refuses is only taken off', async () => {
    api.importsControllerPreview.mockResolvedValue(
      fail(400, 'Not a CIC CSV export: missing column(s) Solde'),
    )
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
    expect(await screen.findByRole('button', { name: 'Retirer' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it.each([
    [
      fail(400, 'Not a CIC CSV export: missing column(s) Solde'),
      /n’est pas un export CSV CIC/,
    ],
    [
      fail(
        400,
        'Bank exports can only be imported into a checking or savings account',
      ),
      /compte bancaire/,
    ],
    [fail(413, 'The file exceeds the 5 MB limit'), /dépasse 5 Mo/],
    [
      fail(400, 'Unrecognised PDF format: only CIC statements are read'),
      /PDF du CIC seulement.*Claude/,
    ],
    [
      fail(
        400,
        'The statement does not add up to its closing balance: a line was misread',
      ),
      /Relevé mal lu/,
    ],
    [networkFailure(), /Pas de connexion/],
  ])('shows a clear message (%#)', async (result, message) => {
    api.importsControllerPreview.mockResolvedValue(result)
    const { user } = setup()

    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(api.importsControllerPreview).toHaveBeenCalledWith({
      body: { file: expect.any(File), accountId: account.id },
      throwOnError: false,
    })
  })

  it('rejects a file that is neither a CSV nor a PDF without calling the API', async () => {
    const { user } = setup()
    await user.upload(
      await screen.findByLabelText('Fichier CSV ou PDF'),
      csv('releve.xlsx', 'application/vnd.ms-excel.sheet'),
    )
    expect(await screen.findByText('Ni CSV ni PDF.')).toBeVisible()
    expect(api.importsControllerPreview).not.toHaveBeenCalled()
  })
})

describe('ImportPage — drop any PDF (#793)', () => {
  const statement = (overrides = {}) => ({
    index: 0,
    accountKind: 'checking' as const,
    accountId: account.id,
    matchedBy: 'number' as const,
    periodStart: '2026-10-01',
    periodEnd: '2026-10-31',
    rowCount: 3,
    ...overrides,
  })
  const pdf = (name: string) => csv(name, 'application/pdf')

  const press = async (
    user: ReturnType<typeof userEvent.setup>,
    name: string,
  ) => user.click(await screen.findByRole('button', { name }))
  const place = async (
    user: ReturnType<typeof userEvent.setup>,
    name: string,
  ) => user.click(await screen.findByRole('radio', { name }))

  it('shows a statement where it goes, then reads it (#1647)', async () => {
    api.importsControllerIdentify.mockResolvedValue(
      ok({ kind: 'bank_statement', statements: [statement()] }),
    )
    api.importsControllerPreview.mockResolvedValue(ok(pendingDetail))
    const { user } = setup()
    await user.upload(
      await screen.findByLabelText('Fichier CSV ou PDF'),
      pdf('releve.pdf'),
    )
    // One alone: no list to go through. Recognised, chosen, nothing read yet.
    expect(await screen.findByRole('radio', { name: 'Relevé' })).toBeChecked()
    expect(screen.getByText('Relevé CIC')).toBeVisible()
    expect(api.importsControllerPreview).not.toHaveBeenCalled()
    await press(user, 'Terminer')
    await screen.findByRole('region', { name: 'Opérations du relevé' })
    expect(api.importsControllerPreview).toHaveBeenCalledExactlyOnceWith({
      body: { file: expect.any(File), accountId: account.id, statement: 0 },
      throwOnError: false,
    })
  })

  it('asks for the account when nothing names it, then previews', async () => {
    api.importsControllerIdentify.mockResolvedValue(
      ok({
        kind: 'bank_statement',
        statements: [statement({ accountId: null, matchedBy: null })],
      }),
    )
    api.importsControllerPreview.mockResolvedValue(ok(pendingDetail))
    const { user } = setup()
    await user.upload(
      await screen.findByLabelText('Fichier CSV ou PDF'),
      pdf('scan-releve.pdf'),
    )
    expect(await screen.findByText('Quel compte ?')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Terminer' })).toBeDisabled()
    await place(user, 'Compte test')
    await press(user, 'Terminer')
    await screen.findByRole('region', { name: 'Opérations du relevé' })
  })

  it('a wrong guess is corrected before anything is read (#1647)', async () => {
    api.importsControllerIdentify.mockResolvedValue(
      ok({ kind: 'bank_statement', statements: [statement()] }),
    )
    api.documentsControllerFile.mockResolvedValue(ok({ id: 'd1' }))
    const { user } = setup()
    await user.upload(
      await screen.findByLabelText('Fichier CSV ou PDF'),
      pdf('Attestation ZZ.pdf'),
    )
    await place(user, 'Autre')
    await press(user, 'Terminer')
    expect(await screen.findByLabelText('Fichier CSV ou PDF')).toBeVisible()
    expect(api.documentsControllerFile).toHaveBeenCalledExactlyOnceWith({
      body: expect.objectContaining({
        kind: 'other',
        title: 'Attestation ZZ',
      }),
      throwOnError: false,
    })
    expect(api.importsControllerPreview).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith('Document rangé')
  })

  it('lists several, never guesses an unknown one, then says what is left', async () => {
    api.importsControllerIdentify.mockImplementation(
      ({ body }: { body: { file: File } }) =>
        Promise.resolve(
          ok({
            kind: body.file.name === 'paie.pdf' ? 'payslip' : 'unknown',
            statements: [],
          }),
        ),
    )
    api.payslipsControllerRead.mockResolvedValue(fail(400))
    api.documentsControllerFile.mockResolvedValue(ok({ id: 'd1' }))
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), [
      pdf('banque.pdf'),
      pdf('paie.pdf'),
      pdf('publicite.pdf'),
    ])
    const list = await screen.findByRole('list', { name: 'Documents' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    await press(user, 'Retirer publicite')
    await press(user, 'Continuer')
    expect(await screen.findByText('C’est quoi ?')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
    // A statement no reader knows: kept, its operations through Claude.
    await place(user, 'Relevé')
    await press(user, 'Compte test').catch(() => place(user, 'Compte test'))
    await press(user, 'Suivant')
    expect(await screen.findByRole('radio', { name: 'Paie' })).toBeChecked()
    await press(user, 'Terminer')

    expect(await screen.findByText('Illisible pour Capi')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Garder le PDF/ })).toBeNull()
    await press(user, 'Passer par Claude')
    expect(await screen.findByText('Joignez ce PDF')).toBeVisible()
    await user.keyboard('{Escape}')
    await press(user, 'Suivant')
    await press(user, 'Lire la fiche')
    expect(api.importsControllerPreview).not.toHaveBeenCalled()
  })

  it('never points to Claude while « Assistant IA » is off (#1053)', async () => {
    api.importsControllerIdentify.mockResolvedValue(
      ok({ kind: 'unknown', statements: [] }),
    )
    api.documentsControllerFile.mockResolvedValue(ok({ id: 'd1' }))
    const { user } = setup({ assistant: false })
    await user.upload(
      await screen.findByLabelText('Fichier CSV ou PDF'),
      pdf('banque.pdf'),
    )
    await place(user, 'Relevé')
    await press(user, 'Terminer')
    await press(user, 'Comment ça marche')
    expect(document.body.textContent).not.toMatch(AI_WORDS)
  })

  it('« Annuler l’import » asks, then nothing is left (#1647)', async () => {
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), [
      pdf('a.pdf'),
      pdf('b.pdf'),
    ])
    await press(user, 'Annuler l’import')
    expect(
      await screen.findByText('Les 2 documents seront retirés'),
    ).toBeVisible()
    await press(user, 'Retirer')
    expect(await screen.findByLabelText('Fichier CSV ou PDF')).toBeVisible()
    expect(api.documentsControllerFile).not.toHaveBeenCalled()
  })

  it('a statement validated is ticked and the next step comes (#1648)', async () => {
    api.importsControllerIdentify
      .mockResolvedValueOnce(
        ok({ kind: 'bank_statement', statements: [statement()] }),
      )
      .mockResolvedValueOnce(ok({ kind: 'payslip', statements: [] }))
    api.payslipsControllerRead.mockResolvedValue(fail(400))
    api.importsControllerPreview.mockResolvedValue(ok(pendingDetail))
    api.importsControllerCommit.mockResolvedValue(
      ok({
        ...pendingDetail,
        status: 'committed',
        preview: null,
        counts: { ...pendingDetail.counts, inserted: 3 },
      }),
    )
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), [
      pdf('releve.pdf'),
      pdf('paie.pdf'),
    ])
    await press(user, 'Continuer')
    await screen.findByText('Relevé CIC')
    await press(user, 'Suivant')
    await screen.findByText('Fiche de paie')
    await press(user, 'Terminer')
    // Read by itself, never opened by itself among several.
    await user.click(await screen.findByRole('button', { name: 'Vérifier' }))
    await screen.findByRole('region', { name: 'Opérations du relevé' })
    await user.click(
      screen.getByRole('button', { name: /^(Ajouter l|Valider)/ }),
    )
    await user.click(await screen.findByRole('button', { name: 'Suivant' }))
    // The next one by itself; the one before stays a tap away.
    expect(await screen.findByText('Fiche de paie')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Suivant' })).toBeNull()
    await press(user, 'Précédent')
    expect(screen.getByText('3 opérations ajoutées')).toBeVisible()
    expect(screen.getByLabelText('Fait')).toBeVisible()
    await press(user, 'Suivant')

    // Given up, nothing is left to do.
    await user.click(screen.getByRole('button', { name: 'Retirer' }))
    expect(screen.getByRole('list', { name: 'Documents' })).toHaveTextContent(
      '3 opérations ajoutées',
    )
    await user.click(screen.getByRole('button', { name: 'Terminé' }))
    expect(await screen.findByLabelText('Fichier CSV ou PDF')).toBeVisible()
    expect(screen.queryByText('La suite')).not.toBeInTheDocument()
  })
})

describe('ImportPage — a file in no known format (#431)', () => {
  const inspection = {
    encoding: 'windows-1252' as const,
    delimiter: ';' as const,
    headers: ['Date opération', 'Libellé', 'Débit', 'Crédit', 'Catégorie'],
    sample: [['02/10/2026', 'CB CAFE FICTIF', '3,20', '', 'Sorties']],
    lineCount: 1,
    recognised: null,
    suggestion: {
      decimalSeparator: ',' as const,
      dateFormat: 'dd/mm/yyyy' as const,
      columns: {
        date: 'Date opération',
        label: 'Libellé',
        debit: 'Débit',
        credit: 'Crédit',
      },
    },
  }
  const profile = {
    id: 'profile-1',
    name: 'Banque fictive',
    target: 'cash' as const,
    encoding: 'windows-1252' as const,
    delimiter: ';' as const,
    decimalSeparator: ',' as const,
    dateFormat: 'dd/mm/yyyy' as const,
    headers: ['date operation', 'libelle', 'debit', 'credit', 'categorie'],
    columns: { date: 'date operation' },
    lastUsedAt: null,
    createdAt: '2026-11-01T10:00:00.000Z',
  }

  it('asks which column is which, saves the format and previews with it', async () => {
    api.importsControllerPreview
      .mockResolvedValueOnce(
        fail(
          400,
          'Unrecognised CSV format: neither a CIC export, the standard format nor a saved profile',
        ),
      )
      .mockResolvedValueOnce(ok(pendingDetail))
    api.importProfilesControllerInspect.mockResolvedValue(ok(inspection))
    api.importProfilesControllerCreate.mockResolvedValue(ok(profile))
    const { user } = setup()

    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
    expect(
      await screen.findByText('Nouveau format de relevé'),
    ).toBeInTheDocument()
    // The guesses are filled in; the sample helps check them.
    expect(screen.getByLabelText('Date')).toHaveValue('Date opération')
    expect(screen.getByLabelText('Débit')).toHaveValue('Débit')
    expect(screen.getByText('CB CAFE FICTIF')).toBeInTheDocument()

    const submit = screen.getByRole('button', {
      name: 'Enregistrer et prévisualiser',
    })
    // Named after the account's bank by default.
    const name = screen.getByLabelText('Nom du format')
    expect(name).toHaveValue(account.institution)
    await user.clear(name)
    expect(submit).toBeDisabled()
    expect(screen.getByText('Donnez un nom à ce format.')).toBeInTheDocument()
    await user.type(name, 'Banque fictive')
    await user.selectOptions(screen.getByLabelText('Libellé'), 'Date opération')
    expect(
      screen.getByText('Une même colonne est choisie deux fois.'),
    ).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Libellé'), 'Libellé')
    await user.click(submit)

    expect(
      await screen.findByRole('region', { name: 'Opérations du relevé' }),
    ).toBeInTheDocument()
    expect(api.importProfilesControllerCreate).toHaveBeenCalledWith({
      body: {
        name: 'Banque fictive',
        headers: inspection.headers,
        encoding: 'windows-1252',
        delimiter: ';',
        decimalSeparator: ',',
        dateFormat: 'dd/mm/yyyy',
        columns: {
          date: 'Date opération',
          label: 'Libellé',
          debit: 'Débit',
          credit: 'Crédit',
          balance: undefined,
          valueDate: undefined,
        },
      },
      throwOnError: false,
    })
    expect(api.importsControllerPreview).toHaveBeenLastCalledWith({
      body: {
        file: expect.any(File),
        accountId: account.id,
        profileId: 'profile-1',
      },
      throwOnError: false,
    })
  })

  it('changes the format a file was read with, from its preview (#433)', async () => {
    const saved = {
      ...profile,
      columns: {
        date: 'date operation',
        label: 'categorie',
        debit: 'debit',
        credit: 'credit',
      },
    }
    const readWith = {
      ...pendingDetail,
      source: 'csv_profile' as const,
      profileId: saved.id,
      profileName: saved.name,
    }
    const readAgain = {
      ...readWith,
      id: '00000000-0000-4000-8000-0000000000cc',
    }
    api.importProfilesControllerList.mockResolvedValue(ok([saved]))
    api.importsControllerPreview
      .mockResolvedValueOnce(ok(readWith))
      .mockResolvedValueOnce(ok(readAgain))
    api.importProfilesControllerInspect.mockResolvedValue(ok(inspection))
    api.importProfilesControllerUpdate.mockResolvedValue(ok(saved))
    api.importsControllerRemove.mockResolvedValue(
      ok({
        id: readWith.id,
        result: 'discarded',
        removedTransactions: 0,
        restoredManual: 0,
      }),
    )
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())

    await user.click(
      await screen.findByRole('button', { name: 'Changer le format' }),
    )
    expect(await screen.findByText(/est lu avec le format/)).toBeInTheDocument()
    // Starts from the saved format: the label read from the wrong column.
    expect(screen.getByLabelText('Libellé')).toHaveValue('Catégorie')
    await user.selectOptions(screen.getByLabelText('Libellé'), 'Libellé')
    await user.click(
      screen.getByRole('button', { name: 'Enregistrer et relire' }),
    )

    expect(
      await screen.findByRole('region', { name: 'Opérations du relevé' }),
    ).toBeInTheDocument()
    expect(api.importProfilesControllerUpdate).toHaveBeenCalledWith({
      path: { id: saved.id },
      body: expect.objectContaining({
        name: 'Banque fictive',
        columns: expect.objectContaining({ label: 'Libellé' }),
      }),
      throwOnError: false,
    })
    expect(api.importProfilesControllerCreate).not.toHaveBeenCalled()
    expect(api.importsControllerPreview).toHaveBeenLastCalledWith({
      body: {
        file: expect.any(File),
        accountId: account.id,
        profileId: saved.id,
      },
      throwOnError: false,
    })
    // The first reading is dropped: nothing was written by it.
    await waitFor(() =>
      expect(api.importsControllerRemove).toHaveBeenCalledWith({
        path: { id: readWith.id },
        throwOnError: false,
      }),
    )
  })

  it('lists the saved formats and deletes one after confirmation', async () => {
    api.importProfilesControllerList.mockResolvedValue(
      ok([{ ...profile, lastUsedAt: '2026-11-02T09:00:00.000Z' }]),
    )
    api.importProfilesControllerRemove.mockResolvedValue(ok(undefined))
    const { user } = setup()

    await user.click(
      await screen.findByRole('button', { name: /Formats enregistrés/ }),
    )
    const formats = await screen.findByRole('dialog', {
      name: 'Formats enregistrés',
    })
    expect(within(formats).getByText('Banque fictive')).toBeInTheDocument()
    await user.click(
      within(formats).getByRole('button', {
        name: 'Supprimer le format Banque fictive',
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Supprimer' }))
    await waitFor(() =>
      expect(api.importProfilesControllerRemove).toHaveBeenCalledWith({
        path: { id: 'profile-1' },
        throwOnError: false,
      }),
    )
  })
})

describe('ImportPage — preview', () => {
  it('shows the summary, continuity, and every line of the file in order', async () => {
    const { user } = setup()
    const rows = await uploadPreview(user)

    // The account under the page's title, the days covered over the figure.
    expect(screen.getByText('Compte test')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Résumé' })).toHaveTextContent(
      /2 → 5 mars/,
    )

    expect(
      screen.getByText('Des opérations semblent manquer'),
    ).toBeInTheDocument()
    expect(screen.getByText(/^3 → 4 mars · écart/)).toBeInTheDocument()
    expect(screen.queryByText('Fichier déjà importé')).not.toBeInTheDocument()

    // The page is the statement's own, its question a card of the pile.
    expect(
      screen.getByRole('heading', { name: /^Relevé de mars( 2026)?$/ }),
    ).toBeInTheDocument()
    const pile = screen.getByRole('region', { name: 'À décider' })
    expect(within(pile).getByText('Fake Cinema')).toBeInTheDocument()
    expect(within(pile).getByText(/^Déjà notée le 3/)).toBeInTheDocument()

    // Every kind of lines folded into one row, one open at a time.
    expect(within(rows).queryAllByTestId(/^line-/)).toEqual([])
    expect(
      within(rows)
        .getAllByRole('button')
        .map((el) => el.getAttribute('aria-label') ?? el.textContent),
    ).toEqual(['Nouvelles, 2', 'Illisibles1', 'Déjà là1'])
    await user.click(within(rows).getByRole('button', { name: /^Nouvelles/ }))
    expect(
      within(rows)
        .getAllByTestId(/^line-/)
        .map((el) => el.dataset.testid),
    ).toEqual(['line-2', 'line-3'])
    await user.click(within(rows).getByRole('button', { name: /^Illisibles/ }))
    expect(
      within(rows)
        .getAllByTestId(/^line-/)
        .map((el) => el.dataset.testid),
    ).toEqual(['line-7'])
    // One sentence names the faulty value; the form shows the file's values.
    expect(
      lineEl(7).querySelector('[data-slot="issue-sentence"]'),
    ).toHaveTextContent('La date 32/03/2026 n’existe pas.')
    const form7 = within(lineEl(7)).getByRole('form', {
      name: 'Corriger la ligne 7',
    })
    expect(within(form7).getByText(/Dans le fichier :/)).toHaveTextContent(
      'Dans le fichier : 32/03/2026',
    )
    expect(within(form7).getByLabelText('Date')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(
      within(form7).getByText(
        (_, el) =>
          el?.textContent === 'Fichier : CB FAKE KIOSK' && el.tagName === 'P',
      ),
    ).toBeInTheDocument()
    expect(within(form7).getByLabelText('Libellé')).toHaveAttribute(
      'aria-invalid',
      'false',
    )
    // Its form is open from the start.
    expect(
      within(lineEl(7)).getByRole('form', { name: 'Corriger la ligne 7' }),
    ).toBeInTheDocument()
    expect(within(rows).queryByText('CB FAKE GARAGE')).not.toBeInTheDocument()

    const folded = () => within(rows).getByRole('button', { name: /^Déjà là/ })
    expect(folded()).toHaveAttribute('aria-expanded', 'false')
    await user.click(folded())
    expect(folded()).toHaveAttribute('aria-expanded', 'true')
    expect(folded()).toHaveFocus()
    expect(lineEl(5)).toHaveTextContent('CB FAKE GARAGE')
  })

  it('shows what a bank has not confirmed as waiting, with nothing to type', async () => {
    const { user } = setup()
    api.importsControllerPreview.mockResolvedValue(
      ok({
        ...pendingDetail,
        source: 'bank_connection',
        preview: {
          ...pendingDetail.preview!,
          issues: [{ lineNumber: 7, message: 'Unknown status' }],
        },
      }),
    )
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
    const rows = await screen.findByRole('region', {
      name: 'Opérations du relevé',
    })
    await user.click(within(rows).getByRole('button', { name: /^En attente/ }))
    expect(within(rows).getByText('1 opération en attente')).toBeVisible()
    // A line typed here would come back a second time at the next read.
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.queryByText(/restera de côté/)).not.toBeInTheDocument()
  })

  it('shows the stored transaction a line already imported matches, with a link', async () => {
    const { user } = setup()
    const rows = await uploadPreview(user)
    await user.click(
      within(rows).getByRole('button', {
        name: /^Déjà là/,
      }),
    )
    expect(lineEl(5)).toHaveTextContent(
      'Déjà enregistrée le 02/03/2026 : « CB FAKE GARAGE »',
    )
    const link = within(lineEl(5)).getByRole('link', {
      name: 'Voir l’opération',
    })
    const href = new URL(link.getAttribute('href')!, 'http://app.test')
    expect(href.pathname).toBe('/transactions')
    expect(Object.fromEntries(href.searchParams)).toEqual({
      month: '2026-03',
      account: account.id,
      q: 'CB FAKE GARAGE',
    })
  })

  it('types an unreadable line in place and shows it checked again', async () => {
    const typed = {
      ...pendingDetail.preview!.rows[0],
      index: 4,
      lineNumber: 7,
      bookingDate: '2026-03-31',
      amountCents: -800,
      rawLabel: 'CB FAKE KIOSK',
      merchant: null,
      fixedFrom: pendingDetail.preview!.issues[0],
    }
    api.importsControllerFixLine.mockResolvedValue(
      ok({
        ...pendingDetail,
        counts: { ...pendingDetail.counts, rows: 5, new: 3, issues: 0 },
        preview: {
          ...pendingDetail.preview!,
          issues: [],
          rows: [...pendingDetail.preview!.rows, typed],
        },
      }),
    )
    const { user } = setup()
    await uploadPreview(user)
    expect(
      screen.getByText('1 ligne illisible restera de côté'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Illisibles/ }))
    const form = screen.getByRole('form', { name: 'Corriger la ligne 7' })
    // Starts from what the file held: the amount and the label.
    expect(within(form).getByLabelText('Libellé')).toHaveValue('CB FAKE KIOSK')
    expect(within(form).getByLabelText('Montant')).toHaveValue('8')
    await user.click(within(form).getByRole('button', { name: 'Vérifier' }))
    expect(within(form).getByText('Indiquez la date.')).toBeInTheDocument()
    expect(api.importsControllerFixLine).not.toHaveBeenCalled()

    await pickDay(user, within(form).getByLabelText('Date'), '2026-03-31')
    await user.click(within(form).getByRole('button', { name: 'Vérifier' }))
    await waitFor(() =>
      expect(api.importsControllerFixLine).toHaveBeenCalledWith({
        path: { id: pendingDetail.id, lineNumber: 7 },
        body: {
          bookingDate: '2026-03-31',
          valueDate: null,
          amountCents: -800,
          balanceAfterCents: null,
          rawLabel: 'CB FAKE KIOSK',
        },
        throwOnError: false,
      }),
    )
    // Now a new transaction, under its day, and one of those typed by hand.
    const typedRow = await screen.findByRole('button', {
      name: /^Saisies à la main/,
    })
    expect(
      screen.queryByRole('button', { name: /^Illisibles/ }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Nouvelles, 3' }))
    expect(
      within(screen.getByRole('region', { name: 'Mardi 31' })).getByTestId(
        'line-7',
      ),
    ).toBeInTheDocument()
    await user.click(typedRow)

    expect(screen.queryByText(/restera de côté/)).not.toBeInTheDocument()
    // Nothing is written before « Valider ».
    expect(api.importsControllerCommit).not.toHaveBeenCalled()

    // Put back as unreadable.
    api.importsControllerUnfixLine.mockResolvedValue(ok(pendingDetail))
    await user.click(
      within(screen.getByTestId('typed-7')).getByRole('button', {
        name: 'Ne pas importer',
      }),
    )
    await user.click(await screen.findByRole('button', { name: /^Illisibles/ }))
    expect(
      screen.getByRole('form', { name: 'Corriger la ligne 7' }),
    ).toBeInTheDocument()
    expect(api.importsControllerUnfixLine).toHaveBeenCalledWith({
      path: { id: pendingDetail.id, lineNumber: 7 },
      throwOnError: false,
    })
  })

  it('asks about a maybe-same operation, compared in full by a tap', async () => {
    const { user } = setup()
    await uploadPreview(user)
    const pile = screen.getByRole('region', { name: 'À décider' })
    expect(
      screen.getByRole('button', { name: 'Ajouter les 2 opérations' }),
    ).toBeInTheDocument()

    await user.click(within(pile).getByRole('button', { name: /^Comparer/ }))
    const panel = await screen.findByRole('dialog', {
      name: 'La même opération ?',
    })
    expect(within(panel).getByText('FAKE CINEMA SHEET')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Une autre' }))
    expect(await within(pile).findByText('C’est décidé')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ajouter les 3 opérations' }),
    ).toBeInTheDocument()

    // ↶ takes the answer back: the card is on top again, left out.
    await user.click(within(pile).getByRole('button', { name: 'Revenir' }))
    expect(within(pile).getByText('Fake Cinema')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ajouter les 2 opérations' }),
    ).toBeInTheDocument()
    await user.click(within(pile).getByRole('button', { name: 'La même' }))
    expect(within(pile).getByText('C’est décidé')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Ajouter les 2 opérations' }),
    ).toBeInTheDocument()
  })

  it('warns when the same file was already imported', async () => {
    const { user } = setup()
    api.importsControllerPreview.mockResolvedValue(
      ok({
        ...pendingDetail,
        alreadyImported: {
          importId: committedSummary.id,
          committedAt: '2026-03-01T09:01:00.000Z',
        },
      }),
    )
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
    expect(
      await screen.findByText(/^Déjà importé le 1 mars/),
    ).toBeInTheDocument()
  })

  it('commits the conflict decisions and the category overrides of imported rows', async () => {
    api.importsControllerCommit.mockResolvedValue(
      ok({
        ...pendingDetail,
        status: 'committed',
        committedAt: '2026-04-01T08:05:00.000Z',
        preview: null,
        counts: { ...pendingDetail.counts, inserted: 3, skipped: 0 },
      }),
    )
    const { user } = setup()
    await uploadPreview(user)

    // A category picked for a new row; the duplicate said to be another
    // operation keeps the category the rules gave it.
    await user.click(screen.getByRole('button', { name: /^Nouvelles/ }))
    await user.click(categoryField('Préciser « CB FAKE BAKERY »'))
    await user.click(await screen.findByRole('button', { name: /^Catégorie/ }))
    await pickCategory(user, 'Loisirs')
    await user.click(screen.getByRole('button', { name: 'C’est bon' }))
    await user.click(screen.getByRole('button', { name: 'Une autre' }))

    const historyCalls = api.importsControllerList.mock.calls.length
    await user.click(
      screen.getByRole('button', { name: 'Ajouter les 3 opérations' }),
    )

    await waitFor(() =>
      expect(api.importsControllerCommit).toHaveBeenCalledWith({
        path: { id: pendingDetail.id },
        body: {
          conflictResolutions: [{ rowIndex: 2, action: 'import' }],
          categoryOverrides: [{ rowIndex: 0, categoryId: 'cat-fun' }],
        },
        throwOnError: false,
      }),
    )
    expect(await screen.findByText('Import terminé')).toBeInTheDocument()
    expect(
      screen.getByText(/3 opérations ajoutées à Compte test/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Voir les opérations' }),
    ).toHaveAttribute('href', '/transactions')
    // The uncategorized salary row goes to « À revoir » in Opérations.
    expect(screen.getByRole('link', { name: 'À revoir' })).toHaveAttribute(
      'href',
      '/transactions?review=true&month=all',
    )
    // Balances are refetched, and the history once back on Relevés.
    expect(api.accountsControllerList.mock.calls.length).toBeGreaterThan(1)
    await user.click(
      screen.getByRole('button', { name: 'Importer un autre fichier' }),
    )
    await waitFor(() =>
      expect(api.importsControllerList.mock.calls.length).toBeGreaterThan(
        historyCalls,
      ),
    )
  })

  it('discards the pending import on cancel', async () => {
    api.importsControllerRemove.mockResolvedValue(
      ok({
        id: pendingDetail.id,
        result: 'discarded',
        removedTransactions: 0,
        restoredManual: 0,
      }),
    )
    const { user } = setup()
    await uploadPreview(user)

    await user.click(
      screen.getByRole('button', { name: 'Abandonner ce relevé' }),
    )

    await waitFor(() =>
      expect(api.importsControllerRemove).toHaveBeenCalledWith({
        path: { id: pendingDetail.id },
        throwOnError: false,
      }),
    )
    expect(
      await screen.findByLabelText('Fichier CSV ou PDF'),
    ).toBeInTheDocument()
    expect(api.importsControllerCommit).not.toHaveBeenCalled()
  })
})

/** The account's row opens its imports; then the import's « Annuler ». */
describe('ImportPage — accounts', () => {
  it('shows each account as a card, with what it lacks', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-04-10T10:00:00Z'),
    })
    api.importsControllerList.mockResolvedValue(ok([committedSummary]))
    setup()
    const row = await screen.findByRole('link', { name: /Compte test/ })
    // March missing, said under the name; the rest is on the account's page.
    expect(row).toHaveTextContent('Mars manque')
    expect(
      screen.getByRole('button', { name: 'Ajouter un relevé à Compte test' }),
    ).toBeVisible()
    expect(row).toHaveAttribute('href', `/import/account/${account.id}`)
    expect(
      screen.queryByRole('list', { name: 'Mois importés' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Annuler l’import/ }),
    ).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('says « À jour » when nothing is missing, with nothing to add', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-05T10:00:00Z'),
    })
    api.importsControllerList.mockResolvedValue(ok([committedSummary]))
    setup()
    const row = await screen.findByRole('link', { name: /Compte test/ })
    expect(row).toHaveTextContent('À jour')
    expect(
      screen.queryByRole('button', { name: /Ajouter un relevé à/ }),
    ).toBeNull()
    vi.useRealTimers()
  })

  it('counts the balance gaps on the card (#1277)', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-03-05T10:00:00Z'),
    })
    api.importsControllerList.mockResolvedValue(ok([committedSummary]))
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
    expect(
      await screen.findByRole('link', { name: /1 écart de solde/ }),
    ).toHaveTextContent('Compte test')
    vi.useRealTimers()
  })

  it('opened from an account, lists it first, the way back to it (#1277)', async () => {
    api.accountsControllerList.mockResolvedValue(
      ok([account, { ...account, id: 'other-account', name: 'Livret test' }]),
    )
    api.importsControllerList.mockResolvedValue(ok([committedSummary]))
    setup({ accountId: 'other-account' })
    const list = await screen.findByRole('list', { name: 'Comptes' })
    expect(
      within(list)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/import/account/other-account',
      `/import/account/${account.id}`,
    ])
    expect(
      screen.getByRole('link', { name: 'Retour à Livret test' }),
    ).toHaveAttribute('href', '/accounts/other-account')
  })

  it('adds a statement to the account its card names, whatever the file is called', async () => {
    api.accountsControllerList.mockResolvedValue(
      ok([account, { ...account, id: 'other-account', name: 'Livret test' }]),
    )
    api.importsControllerPreview.mockResolvedValue(ok(pendingDetail))
    const { user } = setup()
    await user.click(
      await screen.findByRole('button', {
        name: 'Ajouter un relevé à Livret test',
      }),
    )
    await user.upload(screen.getByLabelText('Fichier CSV ou PDF'), csv())
    await waitFor(() =>
      expect(api.importsControllerPreview).toHaveBeenCalledWith({
        body: { file: expect.any(File), accountId: 'other-account' },
        throwOnError: false,
      }),
    )
  })

  it('asks for the account of an export nothing names', async () => {
    api.accountsControllerList.mockResolvedValue(
      ok([account, { ...account, id: 'other-account', name: 'Livret test' }]),
    )
    api.importsControllerPreview.mockResolvedValue(ok(pendingDetail))
    const { user } = setup()
    await user.upload(await screen.findByLabelText('Fichier CSV ou PDF'), csv())
    await user.click(await screen.findByRole('button', { name: /Livret test/ }))
    await screen.findByRole('region', { name: 'Opérations du relevé' })
    expect(api.importsControllerPreview).toHaveBeenCalledWith({
      body: { file: expect.any(File), accountId: 'other-account' },
      throwOnError: false,
    })
  })
})

/** « L'année dans la carte » (#1650). */
describe('ImportPage — the year on its card', () => {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    operations: i === 11 ? 0 : i + 1,
  }))
  beforeEach(() =>
    api.coverageControllerStatements.mockResolvedValue(
      ok({ lastOperation: '2026-11-20', months }),
    ),
  )

  it('gives the big figure to the month touched, then back to the day', async () => {
    const { user } = setup()
    const year = await screen.findByRole('slider', {
      name: 'Opérations par mois',
    })
    expect(screen.getByText(/^20 nov\./)).toBeVisible()
    expect(year).toHaveAttribute('aria-valuetext', '11 opérations en novembre')
    year.focus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('opérations en octobre')).toBeVisible()
    expect(screen.queryByText('Dernière opération')).toBeNull()
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(screen.getByText('opération en décembre')).toBeVisible()
    await user.tab()
    expect(
      await screen.findByText('Dernière opération', {}, { timeout: 3000 }),
    ).toBeVisible()
  })

  it('is there without a bank to connect', async () => {
    setup()
    expect(await screen.findByText('Dernière opération')).toBeVisible()
    expect(screen.queryByText('Relier')).toBeNull()
  })

  it('has no card with neither an operation nor a bank', async () => {
    api.coverageControllerStatements.mockResolvedValue(
      ok({ lastOperation: null, months: [] }),
    )
    setup()
    await screen.findByRole('list', { name: 'Comptes' })
    expect(screen.queryByRole('region', { name: 'Mes relevés' })).toBeNull()
  })
})
