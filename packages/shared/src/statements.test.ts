import { describe, expect, it } from 'vitest'
import {
  accountLabel,
  coverageLabel,
  coverageMonths,
  fileStem,
  firstAccountId,
  formatShortPeriod,
  groupByAccount,
  guessAccountId,
  importsStatus,
  missingMonths,
  removedWords,
  shortImportLine,
  statementWarning,
  statusLine,
  undoDescription,
} from './statements'
import type { ImportItem, StatementAccount } from './statements'

/** Synthetic data only. */
const account: StatementAccount = {
  id: 'checking-id',
  name: 'Compte test',
  type: 'checking',
  institution: 'CIC',
}
const savings: StatementAccount = {
  ...account,
  id: 'savings-id',
  name: 'Livret test',
  type: 'savings',
}

const summary: ImportItem & { counts: { inserted: number } } = {
  id: 'import-1',
  accountId: account.id,
  accountName: account.name,
  fileName: 'old-export.csv',
  status: 'committed',
  periodStart: '2026-02-01',
  periodEnd: '2026-02-28',
  createdAt: '2026-03-01T09:00:00.000Z',
  committedAt: '2026-03-01T09:01:00.000Z',
  counts: { inserted: 12 },
}

const committed = (start: string, end: string) => ({
  ...summary,
  periodStart: start,
  periodEnd: end,
})

const shape = (imports: ImportItem[], today: string, count = 6) =>
  coverageMonths(imports, today, count).map((m) => `${m.month}:${m.coverage}`)

describe('coverageMonths', () => {
  it('marks months before the first import as before, and nothing missing', () => {
    expect(shape([], '2026-11-29', 3)).toEqual([
      '2026-09:before',
      '2026-10:before',
      '2026-11:current',
    ])
  })

  it('reads full, partial, missing and the current month', () => {
    const imports = [
      committed('2026-06-02', '2026-07-30'),
      // August missing, September from the 15th.
      committed('2026-09-15', '2026-10-31'),
      committed('2026-11-01', '2026-11-20'),
    ]
    expect(shape(imports, '2026-11-29')).toEqual([
      '2026-06:full',
      '2026-07:full',
      '2026-08:gap',
      '2026-09:partial',
      '2026-10:full',
      '2026-11:partial',
    ])
    const months = coverageMonths(imports, '2026-11-29', 6)
    expect(missingMonths(months)).toEqual(['août'])
    expect(coverageLabel(months[2])).toBe('août 2026 : manquant')
  })

  it('joins statements a few days apart and ignores pending imports', () => {
    const imports = [
      committed('2026-09-01', '2026-09-24'),
      committed('2026-09-29', '2026-10-31'),
      { ...committed('2026-12-01', '2026-12-31'), status: 'pending' as const },
    ]
    expect(shape(imports, '2026-12-10', 4)).toEqual([
      '2026-09:full',
      '2026-10:full',
      '2026-11:gap',
      '2026-12:current',
    ])
  })

  it('crosses a year', () => {
    expect(
      shape([committed('2025-12-01', '2026-01-31')], '2026-02-03', 3),
    ).toEqual(['2025-12:full', '2026-01:full', '2026-02:current'])
  })
})

describe('groupByAccount', () => {
  it('gives each account its imports, newest first, the asked one on top', () => {
    const older = { ...summary, id: 'a', committedAt: '2026-01-05T09:00:00Z' }
    const newer = { ...summary, id: 'b', committedAt: '2026-02-05T09:00:00Z' }
    const groups = groupByAccount(
      [account, savings],
      [older, newer],
      savings.id,
    )
    expect(groups.map((group) => group.id)).toEqual([savings.id, account.id])
    expect(groups[1].imports.map((item) => item.id)).toEqual(['b', 'a'])
  })

  it('keeps an import of an account no longer listed', () => {
    const gone = { ...summary, accountId: 'gone', accountName: 'Ancien' }
    expect(groupByAccount([account], [gone]).at(-1)).toMatchObject({
      id: 'gone',
      name: 'Ancien',
      imports: [gone],
    })
  })
})

describe('an account’s card', () => {
  const today = '2026-03-10'

  it('says the day of the last import', () => {
    const status = importsStatus({ imports: [summary] }, today)
    expect(status).toEqual({ missing: [], waiting: false, last: '1 mars' })
    expect(statusLine(status)).toBe('1 mars')
  })

  it('says the months missing first', () => {
    const imports = [committed('2025-12-01', '2025-12-31'), summary]
    expect(statusLine(importsStatus({ imports }, today))).toBe('Manque janvier')
  })

  it('says a preview waits, but not the one open', () => {
    const pending = { ...summary, id: 'p', status: 'pending' as const }
    expect(importsStatus({ imports: [pending] }, today).waiting).toBe(true)
    expect(importsStatus({ imports: [pending] }, today, 'p').waiting).toBe(
      false,
    )
    expect(statusLine(importsStatus({ imports: [] }, today))).toBe('Aucun')
  })

  it('says what is wrong in a pill: months first, then balance gaps', () => {
    expect(statementWarning(['août', 'septembre'], 3)).toBe('Manque 2 mois')
    expect(statementWarning(['août'], 0)).toBe('Manque août')
    expect(statementWarning([], 1)).toBe('1 écart')
    expect(statementWarning([], 2)).toBe('2 écarts')
    expect(statementWarning([], 0)).toBeNull()
  })

  it('says what an import added and when', () => {
    expect(shortImportLine(summary, '2026')).toBe('+12 · 1 mars')
    expect(formatShortPeriod('2026-02-01', '2026-02-28', '2026')).toBe(
      '1 → 28 févr.',
    )
  })
})

describe('undoDescription', () => {
  const base = {
    fileName: 'export.csv',
    accountName: 'Compte courant',
    inserted: 42,
    edited: 0,
    absorbed: 0,
  }

  it('is the plain sentence when nothing was edited or absorbed', () => {
    expect(undoDescription(base)).toBe(
      '42 opérations ajoutées par « export.csv » sur Compte courant seront supprimées. Cette action est irréversible.',
    )
    expect(undoDescription({ ...base, inserted: 1 })).toBe(
      '1 opération ajoutée par « export.csv » sur Compte courant sera supprimée. Cette action est irréversible.',
    )
  })

  it('counts the rows edited by hand and the manual entries put back', () => {
    expect(undoDescription({ ...base, edited: 12, absorbed: 3 })).toBe(
      '42 opérations ajoutées par « export.csv » sur Compte courant seront supprimées, dont 12 modifiées à la main et 3 rapprochées de vos saisies : ces 3 saisies seront remises comme saisies manuelles. Réimporter le fichier ne rendra pas les modifications.',
    )
    expect(undoDescription({ ...base, edited: 1 })).toBe(
      '42 opérations ajoutées par « export.csv » sur Compte courant seront supprimées, dont 1 modifiée à la main. Réimporter le fichier ne rendra pas les modifications.',
    )
    expect(undoDescription({ ...base, absorbed: 1 })).toBe(
      '42 opérations ajoutées par « export.csv » sur Compte courant seront supprimées, dont 1 rapprochée d’une saisie : cette saisie sera remise comme saisie manuelle.',
    )
  })

  it('says what was removed', () => {
    expect(
      removedWords({
        result: 'undone',
        removedTransactions: 3,
        restoredManual: 1,
      }),
    ).toBe('Import annulé : 3 opérations supprimées, 1 saisie remise')
    expect(
      removedWords({
        result: 'discarded',
        removedTransactions: 0,
        restoredManual: 0,
      }),
    ).toBe('Aperçu supprimé')
  })
})

describe('guessAccountId (#540)', () => {
  const previous = {
    ...summary,
    accountId: savings.id,
    fileName: 'releve_livret_2026-02-28.csv',
  }

  it('picks the account of the last file of the same name, dates apart', () => {
    expect(fileStem('Releve_Livret_2026-03-31.csv')).toBe(
      fileStem(previous.fileName),
    )
    expect(
      guessAccountId(
        'releve_livret_31-03-2026.csv',
        [previous],
        [account, savings],
      ),
    ).toBe(savings.id)
  })

  it('guesses nothing for another name or an account no longer offered', () => {
    expect(
      guessAccountId('export.csv', [previous], [account, savings]),
    ).toBeUndefined()
    expect(
      guessAccountId('releve_livret_2026-03-31.csv', [previous], [account]),
    ).toBeUndefined()
  })

  it('shows the page’s account first, else the last import’s', () => {
    const accounts = [account, savings]
    expect(firstAccountId(accounts, [previous], undefined)).toBe(savings.id)
    expect(firstAccountId(accounts, [previous], account.id)).toBe(account.id)
    expect(firstAccountId(accounts, undefined, 'unknown')).toBe(account.id)
  })
})

describe('accountLabel', () => {
  it('adds the type only when two accounts read the same', () => {
    expect(accountLabel(account, [account, savings])).toBe('Compte test · CIC')
    const twin = { ...savings, name: account.name }
    expect(accountLabel(twin, [account, twin])).toBe(
      'Compte test · Livret (CIC)',
    )
  })
})
