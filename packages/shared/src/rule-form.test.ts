import { describe, expect, it } from 'vitest'
import {
  amountFieldsOf,
  amountText,
  bodyFromForm,
  boundsOf,
  formFromRule,
  priorityText,
} from './rule-form'
import type { Rule } from './rules'

function rule(
  id: string,
  rank: number,
  labelPattern: string,
  overrides: Partial<Rule> = {},
): Rule {
  return {
    id,
    priority: 0,
    rank,
    enabled: true,
    matchType: 'contains',
    labelPattern,
    accountId: null,
    minAmountCents: null,
    maxAmountCents: null,
    categoryId: 'c1',
    merchant: null,
    counterpartAccountId: null,
    ...overrides,
  }
}

const FAKEMART = rule('r2', 1, 'FAKEMART', {
  accountId: 'a1',
  minAmountCents: -5_000,
  maxAmountCents: -100,
})

describe('bodyFromForm', () => {
  const form = formFromRule(FAKEMART)

  it('reads amounts straight into cents and clears empty optional fields', () => {
    expect(
      bodyFromForm({
        ...form,
        minAmount: '',
        maxAmount: '1 234,56',
        amountSign: 'out',
        accountId: '',
        merchant: '  ',
      }),
    ).toEqual({
      body: expect.objectContaining({
        minAmountCents: -123_456,
        maxAmountCents: 0,
        accountId: null,
        merchant: null,
        priority: 0,
      }),
    })
  })

  it('sends a destination account only with transfers (#296)', () => {
    const withDestination = { ...form, counterpartAccountId: 'acc-pea' }
    expect(bodyFromForm(withDestination, 'transfer')).toEqual({
      body: expect.objectContaining({ counterpartAccountId: 'acc-pea' }),
    })
    expect(bodyFromForm(withDestination, 'expense')).toEqual({
      body: expect.objectContaining({ counterpartAccountId: null }),
    })
  })

  it('rejects an empty pattern, no category, a bad amount and min above max', () => {
    expect(bodyFromForm({ ...form, labelPattern: '  ' })).toEqual({
      errors: { labelPattern: 'Saisissez un texte.' },
    })
    expect(bodyFromForm({ ...form, categoryId: '' })).toEqual({
      errors: { categoryId: 'Choisissez une catégorie.' },
    })
    expect(bodyFromForm({ ...form, minAmount: 'abc' })).toEqual({
      errors: { amount: 'Saisissez un montant, par exemple 50 ou 12,90.' },
    })
    expect(bodyFromForm({ ...form, minAmount: '10', maxAmount: '5' })).toEqual({
      errors: { amount: 'Le minimum dépasse le maximum.' },
    })
  })
})

describe('rule amounts typed unsigned (#326)', () => {
  it('signs the typed range: money out is below 0, money in above', () => {
    expect(boundsOf(2_000, 5_000, 'out')).toEqual({
      minAmountCents: -5_000,
      maxAmountCents: -2_000,
    })
    expect(boundsOf(2_000, 5_000, 'in')).toEqual({
      minAmountCents: 2_000,
      maxAmountCents: 5_000,
    })
    // One magnitude alone stops at 0, never across it.
    expect(boundsOf(null, 5_000, 'out')).toEqual({
      minAmountCents: -5_000,
      maxAmountCents: 0,
    })
    expect(boundsOf(null, 5_000, 'in')).toEqual({
      minAmountCents: 0,
      maxAmountCents: 5_000,
    })
    expect(boundsOf(2_000, null, 'out')).toEqual({
      minAmountCents: null,
      maxAmountCents: -2_000,
    })
    expect(boundsOf(null, null, 'in')).toEqual({
      minAmountCents: null,
      maxAmountCents: null,
    })
  })

  it('shows saved bounds unsigned with their sign, and saves them back unchanged', () => {
    for (const [min, max] of [
      [-5_000, -100],
      [null, -100],
      [-5_000, 0],
      [1_000, null],
      [0, 5_000],
      [1_000, 5_000],
      [null, null],
    ] as const) {
      const bounds = { minAmountCents: min, maxAmountCents: max }
      const form = { ...formFromRule({ ...FAKEMART, ...bounds }) }
      expect(form.keptAmounts).toBeNull()
      expect(bodyFromForm(form)).toEqual({
        body: expect.objectContaining(bounds),
      })
    }
    expect(
      amountFieldsOf({ minAmountCents: -5_000, maxAmountCents: -100 }),
    ).toEqual({
      minAmount: '1',
      maxAmount: '50',
      amountSign: 'out',
    })
  })

  it('keeps a condition the fields cannot show until an amount is typed', () => {
    for (const [min, max] of [
      [-5_000, 5_000],
      [-5_000, null],
      [null, 5_000],
    ] as const) {
      const bounds = { minAmountCents: min, maxAmountCents: max }
      const form = formFromRule({ ...FAKEMART, ...bounds })
      expect(form.keptAmounts).toEqual(bounds)
      expect(form.minAmount).toBe('')
      expect(bodyFromForm(form)).toEqual({
        body: expect.objectContaining(bounds),
      })
      expect(
        bodyFromForm({ ...form, keptAmounts: null, maxAmount: '20' }),
      ).toEqual({
        body: expect.objectContaining({
          minAmountCents: -2_000,
          maxAmountCents: 0,
        }),
      })
    }
  })
})

describe("a rule's settings in words", () => {
  it('says the amount condition, or that there is none', () => {
    expect(amountText(formFromRule(rule('r9', 0, 'TEST')))).toBe('Tous')
    expect(amountText(formFromRule(FAKEMART))).toBe(
      'entre -50,00\u00a0€ et -1,00\u00a0€',
    )
    expect(amountText({ ...formFromRule(FAKEMART), minAmount: 'abc' })).toBe(
      'À corriger',
    )
  })

  it('says the priority with its sign', () => {
    expect(priorityText(0)).toBe('Normale')
    expect(priorityText(2)).toBe('+2')
    expect(priorityText(-1)).toBe('-1')
  })
})
