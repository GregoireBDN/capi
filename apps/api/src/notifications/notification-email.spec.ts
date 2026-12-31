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
  it('names the expense and its day', () => {
    expect(
      say('repayment_requested', ASKED, ['Restaurant', '2026-11-19']),
    ).toEqual({
      about: 'owed',
      sentence: `${ASKED} pour le restaurant du\u00a019 novembre`,
      lines: [],
    })
  })

  it('quotes a title it has no article for', () => {
    expect(
      say('repayment_requested', ASKED, ['Chez Léon', '2026-12-01']).sentence,
    ).toBe(`${ASKED} pour «\u00a0Chez Léon\u00a0», le\u00a01er décembre`)
  })

  it('stays right when a job cannot read the title', () => {
    expect(say('repayment_requested', ASKED, ['', '2026-11-19']).sentence).toBe(
      `${ASKED} pour une dépense du\u00a019 novembre`,
    )
    expect(
      say('shared_expense_added', 'Alex a contesté une dépense', [
        '',
        '2026-11-19',
      ]).sentence,
    ).toBe('Alex a contesté une dépense, celle du\u00a019 novembre')
  })

  it('counts several expenses, then lists them, beyond three too', () => {
    const email = say(
      'repayment_requested',
      ASKED,
      ['Restaurant', '2026-11-19'],
      ['Taxi', '2026-11-20'],
      ['', '2026-11-21'],
      ['Courses', '2026-11-22'],
      ['Cinéma', '2026-11-23'],
    )
    expect(email.sentence).toBe(`${ASKED} pour 5 dépenses`)
    expect(email.lines).toEqual([
      'Restaurant, 19 novembre',
      'Taxi, 20 novembre',
      'Dépense du 21 novembre',
      'et 2 autres',
    ])
  })

  it('says what was repaid, added or contested', () => {
    expect(
      say('friend_repaid', 'Alex t’a remboursé', ['Cinéma', '2026-11-02'])
        .sentence,
    ).toBe('Alex t’a remboursé le cinéma du\u00a02 novembre')
    expect(
      say('friend_repaid', 'Alex t’a remboursé une partie', [
        'Hôtel',
        '2026-11-02',
      ]).sentence,
    ).toBe('Alex t’a remboursé une partie pour l’hôtel du\u00a02 novembre')
    expect(
      say('shared_expense_added', 'Alex a ajouté une dépense à partager', [
        'Courses',
        '2026-11-02',
      ]).sentence,
    ).toBe(
      'Alex a ajouté une dépense à partager\u00a0: les courses du\u00a02 novembre',
    )
  })

  it('reads back every month `claimLines` writes', () => {
    for (let month = 1; month <= 12; month++) {
      const bookedOn = `2026-${String(month).padStart(2, '0')}-09`
      const long = new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(`${bookedOn}T00:00:00Z`))
      expect(
        say('repayment_requested', ASKED, ['Taxi · retour', bookedOn]).sentence,
      ).toBe(`${ASKED} pour «\u00a0Taxi · retour\u00a0», le\u00a0${long}`)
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
