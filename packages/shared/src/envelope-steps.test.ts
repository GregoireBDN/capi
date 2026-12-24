import { describe, expect, it } from 'vitest'
import { dueDateOf, monthlyNeed, stepErrors, stepsOf } from './envelope-steps'

const today = '2026-12-24'
const answers = {
  name: 'Lisbonne',
  noTarget: false,
  targetCents: 1_200_00,
  when: '6' as const,
  date: '',
  startCents: 200_00,
  freeCents: 500_00,
}

describe('the steps of a new envelope', () => {
  it('skips « Pour quand ? » without a target', () => {
    expect(stepsOf(false)).toContain('when')
    expect(stepsOf(true)).not.toContain('when')
  })

  it('has nothing to say when every step is filled', () => {
    expect(stepErrors(answers, today)).toEqual({})
  })

  it('says what each step misses', () => {
    expect(
      stepErrors(
        { ...answers, name: ' ', targetCents: null, when: null },
        today,
      ),
    ).toEqual({
      name: 'Indiquez un nom.',
      amount: 'Indiquez un montant.',
      when: 'Choisissez une échéance.',
    })
    expect(
      stepErrors({ ...answers, when: 'date', date: today }, today).when,
    ).toBe('Choisissez une date à venir.')
    expect(stepErrors({ ...answers, startCents: 600_00 }, today).start).toMatch(
      /^Au plus 500,00/,
    )
  })

  it('needs no target amount without a target', () => {
    expect(
      stepErrors({ ...answers, noTarget: true, targetCents: null }, today)
        .amount,
    ).toBeUndefined()
  })

  it('spreads what is left over the months to the due day', () => {
    const due = dueDateOf('6', '', today)
    expect(due).toBe('2027-06-24')
    // 1 000 € left over 6 months.
    expect(monthlyNeed(answers, today, due!)).toBe(Math.ceil(1_000_00 / 6))
    expect(
      monthlyNeed({ ...answers, targetCents: null }, today, due!),
    ).toBeNull()
  })
})
