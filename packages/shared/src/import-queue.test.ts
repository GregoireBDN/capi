import { describe, expect, it } from 'vitest'
import { buildQueue } from './import-queue'

/** Synthetic data only. */
const account = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Compte test',
  type: 'checking',
}
const livret = {
  ...account,
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Livret test',
  type: 'savings',
}
const joint = {
  ...account,
  id: '00000000-0000-4000-8000-000000000003',
  name: 'Joint test',
}
const accounts = [account, livret, joint]
const pdf = (name: string) => ({ name, type: 'application/pdf' })
const statement = (overrides = {}) => ({
  index: 0,
  accountKind: 'checking' as const,
  accountId: null,
  matchedBy: null,
  periodStart: null,
  periodEnd: null,
  rowCount: 1,
  ...overrides,
})
const imported = (fileName: string, accountId: string) => ({
  fileName,
  accountId,
  createdAt: '2026-11-01T08:00:00Z',
})
const context = {
  accounts,
  imports: [] as ReturnType<typeof imported>[],
  picked: null,
  fallback: account.id,
}

describe('buildQueue (#793)', () => {
  it('keeps the order of the drop, one entry per statement of a PDF', () => {
    const queue = buildQueue(
      [
        {
          file: pdf('paie.pdf'),
          identified: { kind: 'payslip', statements: [] },
        },
        {
          file: pdf('releve.pdf'),
          identified: {
            kind: 'bank_statement',
            statements: [
              statement({ accountId: joint.id, matchedBy: 'number' }),
              statement({
                index: 1,
                accountKind: 'savings',
                accountId: livret.id,
                matchedBy: 'kind',
              }),
            ],
          },
        },
        { file: pdf('x.pdf'), identified: { kind: 'unknown', statements: [] } },
        { file: pdf('gros.pdf'), error: 'Plus de 5 Mo.' },
      ],
      context,
    )
    expect(queue.map((item) => item.kind)).toEqual([
      'payslip',
      'statement',
      'statement',
      'unknown',
      'error',
    ])
    expect(queue[1]).toMatchObject({ statement: 0, accountId: joint.id })
    expect(queue[2]).toMatchObject({ statement: 1, accountId: livret.id })
  })

  it('only a file the API could not be asked about can be looked at again', () => {
    const [refused, unasked] = buildQueue(
      [
        { file: pdf('gros.pdf'), error: 'Plus de 5 Mo.', again: false },
        { file: pdf('releve.pdf'), error: 'Pas de connexion', again: true },
      ],
      context,
    )
    expect(refused).not.toHaveProperty('again')
    expect(unasked).toMatchObject({ kind: 'error', again: true })
  })

  it('takes the number first, then the name, then the kind', () => {
    const one = (s: object, name = 'releve_2026-10-31.pdf') =>
      buildQueue(
        [
          {
            file: pdf(name),
            identified: { kind: 'bank_statement', statements: [statement(s)] },
          },
        ],
        { ...context, imports: [imported('releve_2026-09-30.pdf', joint.id)] },
      )[0]
    expect(one({ accountId: account.id, matchedBy: 'number' })).toMatchObject({
      accountId: account.id,
    })
    expect(one({ accountId: account.id, matchedBy: 'kind' })).toMatchObject({
      accountId: joint.id,
    })
    expect(
      one({ accountId: account.id, matchedBy: 'kind' }, 'autre.pdf'),
    ).toMatchObject({ accountId: account.id })
    // Nothing names it: asked, never the account shown in the drop area.
    expect(one({}, 'autre.pdf')).toMatchObject({ accountId: null })
  })

  it('never sends a statement to an account of another kind by its name', () => {
    const [item] = buildQueue(
      [
        {
          file: pdf('releve.pdf'),
          identified: {
            kind: 'bank_statement',
            statements: [statement({ accountKind: 'savings' })],
          },
        },
      ],
      { ...context, picked: joint.id },
    )
    expect(item).toMatchObject({ accountId: null })
  })

  it('sends a CSV to the account picked, else named, else shown', () => {
    const csv = { name: 'export.csv', type: 'text/csv' }
    expect(buildQueue([{ file: csv, csv: true }], context)[0]).toMatchObject({
      kind: 'statement',
      accountId: account.id,
    })
    expect(
      buildQueue([{ file: csv, csv: true }], {
        ...context,
        picked: livret.id,
      })[0],
    ).toMatchObject({ accountId: livret.id })
  })
})
