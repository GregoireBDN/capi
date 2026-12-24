import { describe, expect, it } from 'vitest'
import {
  freeCategories,
  incomeSourceText,
  planDraftOf,
  planSince,
  planStartName,
  preparedWords,
} from './budget-plan'

const plain = (text: string) => text.replace(/\s/g, ' ')

describe('a plan’s draft', () => {
  it('starts empty for a new plan', () => {
    expect(planDraftOf({ kind: 'expense', month: '2026-12' })).toEqual({
      category: null,
      amount: '',
      from: '2026-12',
      note: '',
      tracked: false,
    })
  })
  it('opens on the plan in effect', () => {
    const category = { id: 'c', name: 'Courses', color: null, icon: null }
    expect(
      planDraftOf({
        kind: 'expense',
        month: '2026-12',
        category,
        amountCents: 15000,
        note: 'serré',
        tracked: true,
      }),
    ).toEqual({
      category,
      amount: '150',
      from: '2026-12',
      note: 'serré',
      tracked: true,
    })
  })
})

describe('the month a plan starts', () => {
  it('is said in full', () => {
    expect(planSince('2027-01')).toBe('à partir de janvier 2027')
  })
  it('is short on the form, with its year only when it is another one', () => {
    expect(planStartName('2026-12', '2026-12')).toBe('déc.')
    expect(planStartName('2027-01', '2026-12')).toBe('janv. 27')
  })
})

describe('the categories a new plan can take', () => {
  const categories = [
    { id: 'v', name: 'Voyages', kind: 'expense' },
    { id: 'c', name: 'Courses', kind: 'expense' },
    { id: 'e', name: 'Énergie', kind: 'expense' },
    { id: 'a', name: 'Ancienne', kind: 'expense', archivedAt: '2026-01-01' },
    { id: 's', name: 'Salaire', kind: 'income' },
    { id: 't', name: 'Virements', kind: 'transfer' },
  ]
  it('leaves out the planned and archived ones, by name', () => {
    const free = freeCategories(categories, ['c'])
    expect(free.expense.map((c) => c.name)).toEqual(['Énergie', 'Voyages'])
    expect(free.income.map((c) => c.name)).toEqual(['Salaire'])
  })
})

describe('a proposal', () => {
  it('says what a prepared target is made of', () => {
    expect(
      preparedWords({
        fixedCents: 16700,
        restCents: 700,
        currentTargetCents: 8000,
      }).map(plain),
    ).toEqual(['167 € fixes', '7 € en moyenne', 'actuel 80 €'])
    expect(
      preparedWords({
        fixedCents: 0,
        restCents: 5000,
        currentTargetCents: null,
      }),
    ).toEqual([])
  })
  it('says where a suggested income comes from', () => {
    expect(
      plain(incomeSourceText({ currentPlannedCents: 19000, sources: [] })),
    ).toBe('Déjà prévu : 190,00 € (reporté)')
    expect(
      incomeSourceText({ currentPlannedCents: null, sources: ['CAF', 'CPAM'] }),
    ).toBe('D’après CAF, CPAM')
  })
})
