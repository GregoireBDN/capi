import { describe, expect, it } from 'vitest'
import { categorySections, entryKinds, searchable } from './category-sections'
import type { SectionCategory } from './category-sections'
import { FAMILY_COLORS } from './palette'

const category = (
  name: string,
  kind: SectionCategory['kind'],
  color: string | null = null,
  archivedAt: string | null = null,
): SectionCategory => ({ id: name, name, kind, color, archivedAt })

const ALL = [
  category('Autres dépenses', 'expense', FAMILY_COLORS.other),
  category('Santé', 'expense', FAMILY_COLORS.leisure),
  category('Loyer', 'expense', FAMILY_COLORS.home),
  category('Énergie', 'expense', FAMILY_COLORS.home),
  category('Courses', 'expense', FAMILY_COLORS.eating),
  category('Jardin', 'expense', '#123456'),
  category('Ancienne', 'expense', FAMILY_COLORS.home, '2026-01-01'),
  category('Salaire', 'income', FAMILY_COLORS.income),
  category('Épargne', 'transfer', FAMILY_COLORS.savings),
]

const titles = (options?: Parameters<typeof categorySections>[1]) =>
  categorySections(ALL, options).map(({ title }) => title)
const names = (
  kind: SectionCategory['kind'],
  options?: Parameters<typeof categorySections>[1],
) =>
  categorySections(ALL, options)
    .find((section) => section.kind === kind)
    ?.categories.map(({ name }) => name)

describe('categorySections', () => {
  it('files money in as a revenue, or as the refund of an expense', () => {
    expect(titles({ moneyIn: true })).toEqual([
      'Revenus',
      'Remboursement de…',
      'Virements',
    ])
  })

  it('starts with the expenses for money out', () => {
    expect(titles()).toEqual(['Dépenses', 'Virements', 'Revenus'])
  })

  it('keeps the kinds asked for', () => {
    expect(titles({ moneyIn: true, kinds: ['income', 'expense'] })).toEqual([
      'Revenus',
      'Remboursement de…',
    ])
  })

  it('keeps the categories of a colour together, then by name, grey last', () => {
    expect(names('expense')).toEqual([
      'Courses',
      'Énergie',
      'Loyer',
      'Santé',
      'Jardin',
      'Autres dépenses',
    ])
  })

  it('hides an archived category, but the chosen one', () => {
    expect(names('expense', { value: 'Ancienne' })).toContain('Ancienne')
  })

  it('searches without accents, and leaves out what holds nothing', () => {
    expect(titles({ query: ' energie' })).toEqual(['Dépenses'])
    expect(names('expense', { query: 'ENERGIE' })).toEqual(['Énergie'])
    expect(titles({ query: 'zzz' })).toEqual([])
  })
})

describe('entryKinds', () => {
  it('lets money in be an income or a refund', () => {
    expect(entryKinds('income', true)).toEqual(['income', 'expense'])
    expect(entryKinds('expense', true)).toEqual(['income', 'expense'])
  })

  it('keeps the kind chosen otherwise', () => {
    expect(entryKinds('expense', false)).toEqual(['expense'])
    expect(entryKinds('income', false)).toEqual(['income'])
    expect(entryKinds('transfer', true)).toEqual(['transfer'])
  })
})

describe('searchable', () => {
  it('drops the case and the accents', () => {
    expect(searchable(' Énergie ')).toBe('energie')
  })
})
