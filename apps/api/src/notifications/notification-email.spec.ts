import { describe, expect, it } from 'vitest'
import { noticeEmail } from './notification-email'
import { claimLines } from './notification-text'

const ASKED = 'Alex te demande un remboursement'

const say = (
  kind: string,
  title: string,
  ...claims: [title: string, bookedOn: string][]
) =>
  noticeEmail(kind, {
    title,
    body: claimLines(claims.map(([t, bookedOn]) => ({ title: t, bookedOn }))),
  })

describe('noticeEmail, between friends', () => {
  it('says the short title, then the expense and its day', () => {
    expect(
      say('repayment_requested', ASKED, ['Restaurant', '2026-11-19']),
    ).toEqual({
      about: 'owed',
      sentence: ASKED,
      expenses: [{ name: 'Restaurant', day: '19 novembre' }],
      lines: [],
    })
  })

  it('stays right when a job cannot read the title', () => {
    expect(
      say('friend_repaid', 'Alex t’a remboursé', ['', '2026-12-01']).expenses,
    ).toEqual([{ name: 'Une dépense', day: '1er décembre' }])
  })

  it('lists several expenses, three at most', () => {
    const { expenses, lines } = say(
      'shared_expense_added',
      'Alex a ajouté 5 dépenses à partager',
      ['Restaurant', '2026-11-19'],
      ['Taxi', '2026-11-20'],
      ['', '2026-11-21'],
      ['Courses', '2026-11-22'],
      ['Cinéma', '2026-11-23'],
    )
    expect(expenses).toEqual([
      { name: 'Restaurant', day: '19 novembre' },
      { name: 'Taxi', day: '20 novembre' },
      { name: 'Une dépense', day: '21 novembre' },
    ])
    expect(lines).toEqual(['et 2 autres'])
  })

  it('reads back every month `claimLines` writes', () => {
    for (let month = 1; month <= 12; month++) {
      const bookedOn = `2026-${String(month).padStart(2, '0')}-09`
      const day = new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(`${bookedOn}T00:00:00Z`))
      expect(
        say('repayment_requested', ASKED, ['Taxi · retour', bookedOn]).expenses,
      ).toEqual([{ name: 'Taxi · retour', day }])
    }
  })

  it('leaves a request without its expenses as it is', () => {
    expect(noticeEmail('repayment_requested', { title: ASKED })).toEqual({
      about: 'owed',
      sentence: ASKED,
      lines: [],
    })
  })
})

describe('noticeEmail, the other kinds', () => {
  it('says the one line that holds it all, not twice the same thing', () => {
    expect(
      noticeEmail('budget_over', {
        title: 'Budget dépassé',
        body: 'Budget Courses dépassé',
      }),
    ).toEqual({
      about: 'budget',
      sentence: 'Budget Courses dépassé',
      lines: [],
    })
  })

  it('keeps the title and its lines otherwise', () => {
    expect(
      noticeEmail('security_new_sign_in', {
        title: 'Nouvelle connexion',
        body: 'Chrome · macOS\nPas toi ? Réglages › Sécurité',
      }),
    ).toEqual({
      about: 'security',
      sentence: 'Nouvelle connexion',
      lines: ['Chrome · macOS', 'Pas toi ? Réglages › Sécurité'],
    })
    expect(
      noticeEmail('digest', { title: 'Résumé du jour', body: 'A\nB' }),
    ).toEqual({
      about: 'digest',
      sentence: 'Résumé du jour',
      lines: ['A', 'B'],
    })
  })
})
