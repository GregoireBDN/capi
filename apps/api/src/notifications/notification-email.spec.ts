import { describe, expect, it } from 'vitest'
import { noticeEmail } from './notification-email'
import type { NoticeClaim } from './notification-hooks'

const ASKED = 'Alex te demande un remboursement'

/** An invented share of 48,00 €, of which 12,00 € came back. */
const claim = (change: Partial<NoticeClaim> = {}): NoticeClaim => ({
  title: 'Restaurant',
  bookedOn: '2026-11-19',
  fullyRepaid: false,
  amountCents: 4800,
  repaidCents: 1200,
  remainingCents: 3600,
  disputeNote: null,
  ...change,
})

/** Intl's narrow and plain no-break spaces, as plain ones. */
const plain = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '))

const say = (kind: string, title: string, ...claims: NoticeClaim[]) =>
  plain(noticeEmail(kind, { title, body: 'Restaurant · 19 nov.' }, claims))

describe('noticeEmail, between friends', () => {
  it('says the short title, then the expense in full, what is left first', () => {
    expect(say('repayment_requested', ASKED, claim())).toEqual({
      about: 'owed',
      sentence: ASKED,
      expenses: [
        {
          name: 'Restaurant',
          day: '19 novembre',
          amount: '36,00 €',
          outOf: 'sur 48,00 €',
        },
      ],
      lines: [],
    })
  })

  it('says what came back, or the whole share', () => {
    expect(say('friend_repaid', 'Alex t’a remboursé', claim())).toMatchObject({
      expenses: [{ amount: '12,00 €', outOf: 'sur 48,00 €' }],
    })
    expect(
      say(
        'shared_expense_added',
        'Alex a contesté une dépense',
        claim({ disputeNote: 'Déjà payé' }),
      ),
    ).toMatchObject({
      expenses: [{ amount: '48,00 €', note: '« Déjà payé »' }],
    })
  })

  it('stays right when a job cannot read the title', () => {
    expect(
      say('repayment_requested', ASKED, claim({ title: '' })),
    ).toMatchObject({ expenses: [{ name: 'Une dépense' }] })
  })

  it('adds them all up, ten shown at most', () => {
    const email = noticeEmail(
      'repayment_requested',
      { title: ASKED },
      Array.from({ length: 12 }, () => claim({ remainingCents: 101 })),
    )
    expect(email.expenses).toHaveLength(10)
    expect(email.lines).toEqual(['et 2 autres'])
    expect(plain(email.total)).toBe('12,12 €')
  })

  it('says the phone’s lines when the expenses are gone', () => {
    expect(say('repayment_requested', ASKED)).toEqual({
      about: 'owed',
      sentence: ASKED,
      lines: ['Restaurant · 19 nov.'],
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
