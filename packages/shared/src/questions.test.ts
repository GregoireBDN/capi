import { describe, expect, it } from 'vitest'
import { categoryQuestion, QUESTIONS } from './questions'
import type { Question } from './questions'

/** Each question with plausible words, the longest first. */
const ALL: Question[] = [
  QUESTIONS.operation(),
  QUESTIONS.capture(),
  QUESTIONS.category('Aide familiale'),
  QUESTIONS.rule(),
  QUESTIONS.applyRules(),
  QUESTIONS.budget('Courses'),
  QUESTIONS.plannedIncome('Salaire'),
  QUESTIONS.payslip(),
  QUESTIONS.envelope('Vacances'),
  QUESTIONS.contact('Alex'),
  QUESTIONS.unlinkContact('Alex'),
  QUESTIONS.stopCharge('Loyer', true),
  QUESTIONS.stopCharge('Loyer', false),
  QUESTIONS.sharedLine('Loyer', 'septembre 2026'),
  QUESTIONS.leaveSharedBudget('Alex'),
  QUESTIONS.stopCarShare(),
  QUESTIONS.value('la valeur', '30 sept. 2026'),
  QUESTIONS.statement('30 sept. 2026'),
  QUESTIONS.dividend(),
  QUESTIONS.line('MSCI World'),
  QUESTIONS.holding('BTC'),
  QUESTIONS.typedHolding('BTC'),
  QUESTIONS.walletKey(),
  QUESTIONS.bank('Banque fictive'),
  QUESTIONS.undoImport({ added: 142, edited: 12 }),
  QUESTIONS.dropDocuments(4),
  QUESTIONS.format(),
  QUESTIONS.document(),
  QUESTIONS.closeMonth(3),
  QUESTIONS.moduleOff('Placements'),
  QUESTIONS.signOut(),
  QUESTIONS.session('iPhone'),
  QUESTIONS.notifiedDevice('iPhone'),
  QUESTIONS.passkey('iPhone'),
  QUESTIONS.authenticator(),
  QUESTIONS.assistant('Claude'),
  QUESTIONS.access('Mon script'),
  QUESTIONS.leaveTyping(),
  QUESTIONS.leaveChanges(),
  QUESTIONS.user('Alex'),
  QUESTIONS.stopCounting('Alex'),
  QUESTIONS.message(),
  QUESTIONS.feedback(),
]

const usage = { transactions: 0, rules: 0, budgets: 0, recurringItems: 0 }

describe('QUESTIONS', () => {
  it('are all read here', () => {
    // `stopCharge` is read twice.
    expect(ALL).toHaveLength(Object.keys(QUESTIONS).length + 1)
  })

  it.each(ALL.map((question) => [question.title, question] as const))(
    '%s fits in one glance',
    (title, { about, action, cancel = 'Annuler' }) => {
      expect(title).toMatch(/\u00a0\?$/)
      // Two keys side by side on a phone.
      expect(action.length).toBeLessThanOrEqual(11)
      expect(cancel).not.toBe(action)
      if (about === undefined) return
      // One thought, never two sentences, no full stop.
      expect(about.length).toBeLessThanOrEqual(55)
      expect(about).not.toMatch(/[.;:]/)
      expect(about).not.toMatch(/définiti|irréversible|sans retour/i)
    },
  )

  it('counts what undoing an import loses', () => {
    expect(QUESTIONS.undoImport({ added: 1, edited: 0 }).about).toBe(
      '1 opération retirée',
    )
    expect(QUESTIONS.undoImport({ added: 42, edited: 12 }).about).toBe(
      '42 opérations retirées, dont 12 modifiées à la main',
    )
  })
})

describe('categoryQuestion', () => {
  const asked = (used: Partial<typeof usage>, hasTargets = true) =>
    categoryQuestion('Loisirs', { ...usage, ...used }, hasTargets)

  it('asks alone when nothing uses it, or before it is known', () => {
    const alone = {
      question: QUESTIONS.category('Loisirs'),
      count: null,
      blocked: false,
    }
    expect(asked({})).toEqual(alone)
    expect(categoryQuestion('Loisirs', undefined, true)).toEqual(alone)
  })

  it('names the operations first, then what else uses it', () => {
    const used = asked({ transactions: 153, rules: 5 })
    expect(used).toMatchObject({ count: 153, blocked: false })
    expect(used.question.title).toBe('Où vont ses opérations\u00a0?')
    expect(asked({ rules: 1, budgets: 2 })).toMatchObject({
      count: 1,
      question: { title: 'Où va sa règle\u00a0?' },
    })
    expect(asked({ budgets: 2 }).question.title).toBe('Où va son budget\u00a0?')
  })

  it('says what to do first when it has nowhere to move to', () => {
    expect(asked({ rules: 1 }, false)).toMatchObject({
      count: null,
      blocked: true,
      question: { about: 'Il faut d’abord une autre catégorie' },
    })
  })
})
