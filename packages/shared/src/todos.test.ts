import { describe, expect, it } from 'vitest'
import { todoStep, todoSub } from './todos'

describe('todoStep (#1868)', () => {
  it('names the tasks in words that never need a hyphen', () => {
    expect(todoStep({ kind: 'review', count: 7 })).toEqual({
      key: 'review',
      title: 'Opérations à classer',
    })
    expect(todoStep({ kind: 'balances', count: 2 }).title).toBe('Mes soldes')
  })

  it('names the month to close and the month to budget', () => {
    expect(
      todoStep({ kind: 'close', month: '2026-10', missing: 1 }).title,
    ).toBe('Clôturer octobre')
    expect(todoStep({ kind: 'budget', month: '2026-10' }).title).toBe(
      'Budget d’octobre',
    )
  })

  it('tells two banks and two renewals apart', () => {
    const consent = {
      kind: 'bank_consent',
      name: 'Banque fictive',
      endsOn: '2026-11-26',
      ended: false,
    } as const
    expect(todoStep({ ...consent, id: 'a' })).toEqual({
      key: 'bank-consent-a',
      title: 'Renouveler Banque fictive',
    })
    expect(
      todoStep({
        kind: 'renewal',
        id: 'r',
        name: 'Antivirus test',
        renewalDate: '2026-12-02',
      }),
    ).toEqual({ key: 'renewal-r', title: 'Renouveler Antivirus test ?' })
  })

  it('says one or several', () => {
    expect(todoStep({ kind: 'subscriptions', count: 1 }).title).toBe(
      'Abonnement trouvé',
    )
    expect(todoStep({ kind: 'subscriptions', count: 2 }).title).toBe(
      'Abonnements trouvés',
    )
    const repayment = {
      kind: 'repayment',
      contactName: 'Camille',
      amountCents: 2_400,
    } as const
    expect(todoStep({ ...repayment, count: 1 }).title).toBe(
      'Remboursement trouvé',
    )
    expect(todoStep({ ...repayment, count: 3 }).title).toBe(
      'Remboursements trouvés',
    )
  })
})

describe('todoSub (#1868)', () => {
  const today = '2026-11-21'
  const consent = {
    kind: 'bank_consent',
    id: 'a',
    name: 'Banque fictive',
    endsOn: '2026-11-26',
  } as const

  it('says since when a statement is missing, until when a bank answers', () => {
    expect(
      todoSub({ kind: 'import', dataUntil: '2026-11-11', ageDays: 10 }, today),
    ).toBe('Depuis le 11 nov.')
    expect(
      todoSub({ kind: 'import', dataUntil: null, ageDays: null }, today),
    ).toBeUndefined()
    expect(todoSub({ ...consent, ended: false }, today)).toBe(
      'Connectée jusqu’au 26 nov.',
    )
    expect(todoSub({ ...consent, ended: true }, today)).toBe('Connexion finie')
    expect(todoSub({ kind: 'budget', month: '2026-11' }, today)).toBe(
      'Combien pour chaque dépense en novembre',
    )
  })
})
