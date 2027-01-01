import { describe, expect, it } from 'vitest'
import { monthSteps, stepsTitle } from './month-steps'

const review = (done: string[], over = {}) => ({
  steps: ['imports', 'review_queue', 'budget', 'recurring', 'investments'].map(
    (key) => ({ key, done: done.includes(key) }),
  ),
  acknowledged: [],
  imports: { accounts: [{ missingDays: 9 }], gaps: [] },
  reviewQueue: { count: 4 },
  recurring: { suggestedCount: 1, priceChanges: [], chargedAfterEnd: [] },
  investments: { accounts: [{}, {}, {}] },
  ...over,
})

const checked = (findings: unknown[] = []) => ({
  data: {
    checks: [
      { key: 'balances' as const, status: findings.length ? 'found' : 'ok' },
    ],
    findings,
  },
  isError: false,
})
const ALL = ['imports', 'review_queue', 'recurring', 'investments']
const words = (...args: Parameters<typeof monthSteps>) =>
  monthSteps(...args).map((step) => step.words)

describe('the steps before the close (#1900)', () => {
  it('says what to do, with how many', () => {
    expect(words(review([]), checked([{}, {}]), true)).toEqual([
      'Ajouter les relevés',
      'Revoir 4 opérations',
      'Vérifier 1 abonnement',
      'Mettre à jour 3 soldes',
      'Vérifier 2 points',
    ])
  })

  it('keeps a step in its place once done, and says so', () => {
    const steps = monthSteps(review(['imports', 'recurring']), checked(), true)
    expect(steps.map((step) => [step.key, step.left === null])).toEqual([
      ['imports', true],
      ['review_queue', false],
      ['recurring', true],
      ['investments', false],
      ['integrity', true],
    ])
    expect(steps[0].words).toBe('Relevés ajoutés')
    expect(stepsTitle(steps)).toBe('Avant de clôturer')
  })

  it('is ready once every step is done', () => {
    expect(stepsTitle(monthSteps(review(ALL), checked(), true))).toBe(
      'Prêt à clôturer',
    )
  })

  it('leaves out a module that is off, and checks not answered yet', () => {
    const waiting = { data: undefined, isError: false }
    expect(
      monthSteps(review(ALL), waiting, false).map((step) => step.key),
    ).toEqual(['imports', 'review_queue', 'investments'])
    expect(
      words(review(ALL), { data: undefined, isError: true }, false),
    ).toEqual([
      'Relevés ajoutés',
      'Opérations revues',
      'Soldes à jour',
      'Vérifier les chiffres',
    ])
  })

  it('asks to check the statements when no day is missing but a balance is off', () => {
    const gap = review(['review_queue', 'recurring', 'investments'], {
      imports: { accounts: [{ missingDays: 0 }], gaps: [{}] },
    })
    expect(words(gap, checked(), true)[0]).toBe('Vérifier les relevés')
  })
})
