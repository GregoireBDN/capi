import { describe, expect, it } from 'vitest'
import {
  groupRules,
  listRules,
  overlapSentence,
  reclassified,
  ruleDetails,
  ruleName,
  ruleOperations,
  ruleOverlaps,
  ruleRefusal,
  ruleUse,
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

describe('listRules', () => {
  it('lists every rule beside its category, in the order of the groups', () => {
    expect(
      listRules([PAY, FAKEMART], [GROCERIES, SALARY]).map(
        ({ rule: own, category: to }) => [own.labelPattern, to?.name],
      ),
    ).toEqual([
      ['FAKEMART', 'Courses'],
      ['SALAIRE TEST', 'Salaire'],
    ])
  })

  it('keeps what has the word typed, in its word, renaming or category', () => {
    const renamed = rule('r6', 5, 'FKM', { merchant: 'Épicerie test' })
    const all = [PAY, FAKEMART, renamed]
    const found = (search: string) =>
      listRules(all, [GROCERIES, SALARY], search).map(({ rule: own }) => own.id)
    expect(found(' fake ')).toEqual(['r2'])
    expect(found('epicerie')).toEqual(['r6'])
    expect(found('salaire')).toEqual(['r4'])
    expect(found('courses')).toEqual(['r2', 'r6'])
    expect(found('rien')).toEqual([])
  })
})

describe('overlaps', () => {
  it('keeps the conflicts whose two rules are still there', () => {
    expect(
      ruleOverlaps(
        [
          { winnerRuleId: 'r2', loserRuleId: 'r4', count: 3 },
          { winnerRuleId: 'r2', loserRuleId: 'gone', count: 1 },
        ],
        [FAKEMART, PAY],
      ),
    ).toEqual([{ winner: FAKEMART, loser: PAY, count: 3 }])
  })

  it('says who wins', () => {
    expect(
      overlapSentence({ winner: FAKEMART, loser: PAY, count: 1 }, [
        GROCERIES,
        SALARY,
      ]),
    ).toBe(
      '1 opération correspond aussi à la règle «\u00a0SALAIRE TEST\u00a0» → Salaire : «\u00a0FAKEMART\u00a0» → Courses l’emporte.',
    )
  })
})

describe('a rule in words', () => {
  it('says how often it was used', () => {
    expect(ruleUse(0)).toBe('Jamais')
    expect(ruleUse(1)).toBe('1 fois')
    expect(ruleUse(86)).toBe('86 fois')
  })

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
      'Expression régulière invalide',
    )
    expect(refused('minAmountCents must not exceed maxAmountCents')).toBe(
      'Le minimum est trop grand',
    )
    expect(ruleRefusal({ status: 404, apiMessage: null })).toBe(
      'Cette règle n’existe plus',
    )
    expect(ruleRefusal({ status: 500, apiMessage: null })).toBeNull()
    expect(ruleRefusal(null)).toBeNull()
  })
})
