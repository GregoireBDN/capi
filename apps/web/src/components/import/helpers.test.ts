import {
  conflictReasonFr,
  fileValuesOf,
  issueSentence,
  parseIssueFr,
} from '@capi/shared/import-lines'
import { describe, expect, it } from 'vitest'
import { ApiRequestError } from './api'
import {
  buildCommitPayload,
  countForReview,
  EMPTY_CHOICES,
} from '@capi/shared/import-preview'
import { troubleWords } from '@capi/shared/import-errors'
import { commitErrorMessage, mayReadAgain, uploadErrorMessage } from './errors'
import { formatDate, formatPeriod } from './format'
import { previewRows } from './test-fixtures'

describe('format', () => {
  it('formats calendar dates without a time zone shift', () => {
    expect(formatDate('2026-01-01')).toBe('01/01/2026')
    expect(formatDate('2026-12-31')).toBe('31/12/2026')
  })

  it('describes a period', () => {
    expect(formatPeriod('2026-03-01', '2026-03-31')).toBe(
      'du 01/03/2026 au 31/03/2026',
    )
    expect(formatPeriod('2026-03-01', '2026-03-01')).toBe('le 01/03/2026')
    expect(formatPeriod(null, null)).toBe('—')
  })

  it('translates conflict reasons and parse issues', () => {
    expect(
      conflictReasonFr(
        'Same amount, 2 days apart, same merchant, same balance',
      ),
    ).toBe('Même montant, 2 jours d’écart, même marchand, même solde')
    expect(conflictReasonFr('Something new')).toBeNull()
    expect(parseIssueFr('Invalid balance; Missing label')).toBe(
      'Solde invalide, libellé manquant',
    )
    expect(parseIssueFr('Expected 6 fields, found 4')).toBe(
      '4 colonnes au lieu de 6',
    )
    expect(parseIssueFr('Not in euros')).toBe('Pas en euros')
    expect(parseIssueFr('Unrecognised category')).toBe(
      'Opération d’un type inconnu',
    )
    expect(parseIssueFr('Amount sign does not match the type')).toBe(
      'Montant à l’envers de l’achat ou de la vente',
    )
    expect(parseIssueFr('A delivery of securities with an amount')).toBe(
      'Livraison de titres avec un montant',
    )
    expect(parseIssueFr('Unknown problem')).toBe('ligne illisible')
  })
})

describe('issueSentence', () => {
  const cells = (entries: [string, string, string | null][]) =>
    entries.map(([column, value, field]) => ({
      column,
      value,
      field: field as never,
    }))
  const text = (parts: ReturnType<typeof issueSentence>) =>
    parts.map((p) => (typeof p === 'string' ? p : p.value)).join('')

  it('names the faulty date, or says it is missing', () => {
    expect(
      text(
        issueSentence({
          message: 'Invalid or missing date',
          cells: cells([['Date', '31/11/2026', 'date']]),
        }),
      ),
    ).toBe('La date 31/11/2026 n’existe pas.')
    expect(
      text(
        issueSentence({
          message: 'Invalid or missing date',
          cells: cells([['Date', ' ', 'date']]),
        }),
      ),
    ).toBe('La date est manquante.')
  })

  it('marks the file values apart from the text', () => {
    expect(
      issueSentence({
        message: 'Both debit and credit are filled',
        cells: cells([
          ['Débit', '-5,00', 'debit'],
          ['Crédit', '5,00', 'credit'],
        ]),
      }),
    ).toEqual([
      'Débit ',
      { value: '-5,00' },
      ' et crédit ',
      { value: '5,00' },
      ' sont remplis tous les deux : lequel garder ?',
    ])
  })

  it('joins several problems and falls back on unknown ones', () => {
    const both = cells([
      ['Solde', 'abc', 'balance'],
      ['Libellé', '', 'label'],
    ])
    expect(
      text(
        issueSentence({
          message: 'Invalid balance; Missing label',
          cells: both,
        }),
      ),
    ).toBe('Le solde abc n’est pas un montant. Le libellé est vide.')
    expect(
      text(
        issueSentence({
          message: 'Invalid debit amount',
          cells: cells([['Débit', '1x', 'debit']]),
        }),
      ),
    ).toBe('Le montant 1x n’est pas lisible.')
    expect(
      text(
        issueSentence({
          message: 'Neither debit nor credit is filled',
          cells: [],
        }),
      ),
    ).toBe('Ni débit ni crédit : indiquez le montant.')
    expect(
      text(
        issueSentence({ message: 'Unterminated quoted field', cells: null }),
      ),
    ).toBe('Guillemet non fermé.')
    expect(text(issueSentence({ message: 'Something new', cells: [] }))).toBe(
      'ligne illisible.',
    )
  })

  it('gives the file value of each form field, the blamed ones apart', () => {
    const values = fileValuesOf({
      message: 'Both debit and credit are filled',
      cells: cells([
        ['Date', '19/11/2026', 'date'],
        ['Date de valeur', '19/11/2026', 'valueDate'],
        ['Débit', '-5,00', 'debit'],
        ['Crédit', '5,00', 'credit'],
        ['Libellé', 'CB FAKE', 'label'],
        ['Solde', '', 'balance'],
        ['Note', 'x', null],
      ]),
    })
    expect(values?.values).toEqual({
      date: '19/11/2026',
      amount: '-5,00 / 5,00',
      label: 'CB FAKE',
    })
    expect([...(values?.bad ?? [])]).toEqual(['amount'])
    expect(
      fileValuesOf({ message: 'Unterminated quoted field', cells: null }),
    ).toBeNull()
  })
})

describe('uploadErrorMessage', () => {
  const err = (status: number | null, message?: string) =>
    new ApiRequestError(status, message ?? null)

  it('maps a non-CIC file', () => {
    expect(
      uploadErrorMessage(
        err(400, 'Not a CIC CSV export: missing column(s) Solde'),
      ),
    ).toMatch(/n’est pas un export CSV CIC/)
    expect(
      uploadErrorMessage(err(400, 'Not a CIC CSV export: the file is empty')),
    ).toBe('Le fichier est vide')
  })

  it('maps a file of several accounts', () => {
    expect(
      uploadErrorMessage(
        err(
          400,
          'The file holds several accounts: export one account at a time',
        ),
      ),
    ).toBe('Plusieurs comptes dans ce fichier : exportez-les un par un')
  })

  it('maps a wrong account type and an archived account', () => {
    expect(
      uploadErrorMessage(
        err(
          400,
          'Bank exports can only be imported into a checking or savings account',
        ),
      ),
    ).toMatch(/compte bancaire/)
    expect(
      uploadErrorMessage(err(400, 'Cannot import into an archived account')),
    ).toMatch(/archivé/)
  })

  it('maps too large files, network errors and server errors', () => {
    expect(uploadErrorMessage(err(413))).toMatch(/5 Mo/)
    expect(
      uploadErrorMessage(
        err(400, 'The file has more than 20000 lines: export a shorter period'),
      ),
    ).toMatch(/20 000 lignes/)
    expect(uploadErrorMessage(err(null))).toMatch(/Pas de connexion/)
    expect(uploadErrorMessage(new TypeError('Failed to fetch'))).toMatch(
      /Pas de connexion/,
    )
    expect(uploadErrorMessage(err(502, 'API unreachable'))).toMatch(
      /Pas de connexion/,
    )
    expect(uploadErrorMessage(err(500))).toMatch(/pas marché/)
  })

  it('offers another try for what may pass, never for a refused file', () => {
    expect([null, 415, 500, 502].map((s) => mayReadAgain(err(s)))).toEqual(
      Array(4).fill(true),
    )
    expect(mayReadAgain(new TypeError('Failed to fetch'))).toBe(true)
    expect([400, 401, 413].map((s) => mayReadAgain(err(s)))).toEqual(
      Array(3).fill(false),
    )
  })

  it('leaves « réessayez » to the key under it', () => {
    expect(troubleWords(uploadErrorMessage(err(null)))).toEqual({
      words: 'Pas de connexion',
      offline: true,
    })
    expect(troubleWords(uploadErrorMessage(err(500)))).toEqual({
      words: 'Ça n’a pas marché',
      offline: false,
    })
  })

  it('maps commit conflicts', () => {
    expect(
      commitErrorMessage(err(409, 'This import was already committed')),
    ).toBe('Import déjà validé')
    expect(
      commitErrorMessage(
        err(409, 'This preview is outdated: upload the file again'),
      ),
    ).toMatch(/périmé/)
  })
})

describe('buildCommitPayload', () => {
  it('skips every conflict by default and sends no override', () => {
    expect(buildCommitPayload(previewRows, EMPTY_CHOICES)).toEqual({
      conflictResolutions: [{ rowIndex: 2, action: 'skip' }],
      categoryOverrides: [],
    })
  })

  it('sends overrides only for imported rows whose category changed', () => {
    const payload = buildCommitPayload(previewRows, {
      conflicts: { 4: 'skip' },
      categories: {
        2: 'cat-food', // unchanged: proposed category
        3: 'cat-pay', // new row: sent
        4: 'cat-fun', // skipped conflict: not sent
        5: 'cat-fun', // duplicate: never sent
      },
    })
    expect(payload.categoryOverrides).toEqual([
      { rowIndex: 1, categoryId: 'cat-pay' },
    ])
  })

  it('sends the override of a conflict imported anyway', () => {
    const payload = buildCommitPayload(previewRows, {
      conflicts: { 4: 'import' },
      categories: { 4: 'cat-fun' },
    })
    expect(payload).toEqual({
      conflictResolutions: [{ rowIndex: 2, action: 'import' }],
      categoryOverrides: [{ rowIndex: 2, categoryId: 'cat-fun' }],
    })
  })

  it('counts imported rows left for review', () => {
    expect(countForReview(previewRows, EMPTY_CHOICES)).toBe(1)
    expect(
      countForReview(previewRows, {
        conflicts: { 4: 'import' },
        categories: { 3: 'cat-pay' },
      }),
    ).toBe(1)
  })
})
