import { describe, expect, it } from 'vitest'
import {
  groupRules,
  reclassified,
  ruleDetails,
  ruleName,
  ruleOperations,
  ruleRefusal,
} from './rules'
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

const category = (
  id: string,
  name: string,
  kind: 'expense' | 'income' | 'transfer',
) => ({ id, name, kind })
const GROCERIES = category('c1', 'Courses', 'expense')
const SALARY = category('c4', 'Salaire', 'income')
const PAY = rule('r4', 3, 'SALAIRE TEST', { categoryId: SALARY.id })

describe('groupRules', () => {
  it('puts an unknown category last', () => {
    const orphan = rule('r5', 4, 'GONE TEST', { categoryId: 'missing' })
    expect(
      groupRules([orphan, PAY, FAKEMART], [GROCERIES, SALARY]).map(
        (group) => group.category?.name ?? null,
      ),
    ).toEqual(['Courses', 'Salaire', null])
  })
})

describe('a rule in words', () => {
  it('names it by its keyword and its category', () => {
    expect(ruleName(FAKEMART, [GROCERIES])).toBe(
      '«\u00a0FAKEMART\u00a0» → Courses',
    )
    expect(ruleName(undefined, [])).toBe('une règle supprimée')
  })

  it('lists what is rarer about it', () => {
    const accounts = [
      { id: 'a1', name: 'Compte test' },
      { id: 'a2', name: 'Livret test' },
    ]
    expect(
      ruleDetails(
        { ...FAKEMART, enabled: false, counterpartAccountId: 'a2' },
        accounts,
      ),
    ).toEqual([
      'Désactivée',
      'compte Compte test · entre -50,00\u00a0€ et -1,00\u00a0€',
      'vers Livret test',
    ])
    expect(ruleDetails(PAY, accounts)).toEqual([])
  })

  it('says how many operations moved', () => {
    expect(reclassified(0)).toBe('Aucune opération n’a changé')
    expect(reclassified(1)).toBe('1 opération reclassée')
    expect(reclassified(3)).toBe('3 opérations reclassées')
  })
})

describe('ruleOperations', () => {
  it('shows what moves first, then what is filed there already', () => {
    const matched = [
      { id: 't1', categoryId: 'c9' },
      { id: 't2', categoryId: 'c1' },
      { id: 't3', categoryId: null },
    ]
    const changed = [{ id: 't3', categoryId: null, nextCategoryId: 'c1' }]
    expect(
      ruleOperations(matched, changed, 'c1').map(({ id, next }) => [id, next]),
    ).toEqual([
      ['t3', 'c1'],
      ['t2', undefined],
      ['t1', undefined],
    ])
  })
})

describe('ruleRefusal', () => {
  it("tells the API's refusals apart, and leaves the rest", () => {
    const refused = (apiMessage: string) =>
      ruleRefusal({ status: 400, apiMessage })
    expect(refused('labelPattern is not a valid regular expression')).toBe(
      'Cette expression régulière n’est pas valide.',
    )
    expect(refused('minAmountCents must not exceed maxAmountCents')).toBe(
      'Le montant minimum dépasse le maximum.',
    )
    expect(ruleRefusal({ status: 404, apiMessage: null })).toBe(
      'Cette règle n’existe plus.',
    )
    expect(ruleRefusal({ status: 500, apiMessage: null })).toBeNull()
    expect(ruleRefusal(null)).toBeNull()
  })
})
