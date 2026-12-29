import { describe, expect, it } from 'vitest'
import { FAMILY_COLORS } from '@capi/shared/palette'
import { TRANSACTION_KINDS } from '#/database/schema/domain-enums'
import { insertCategorySchema } from '#/categories/categories.schema'
import { CATEGORY_ICONS } from '#/categories/category-icons'
import { DEFAULT_CATEGORIES } from './default-categories'

describe('DEFAULT_CATEGORIES', () => {
  it('has unique slugs', () => {
    const slugs = DEFAULT_CATEGORIES.map((c) => c.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('has unique display names', () => {
    const names = DEFAULT_CATEGORIES.map((c) => c.name.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
  })

  it.each(DEFAULT_CATEGORIES)('$slug is a valid category row', (category) => {
    expect(category.slug).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/)
    expect(TRANSACTION_KINDS).toContain(category.kind)
    expect(category.color).toMatch(/^#[0-9a-f]{6}$/)
    expect(CATEGORY_ICONS).toContain(category.icon)
    expect(category.name.trim()).toBe(category.name)
    // Fits the column constraints (lengths, enum, not null).
    expect(() => insertCategorySchema.parse(category)).not.toThrow()
  })

  it('has the colour of a family, never one of its own (#1722)', () => {
    const families = new Set<string>(Object.values(FAMILY_COLORS))
    for (const { slug, color } of DEFAULT_CATEGORIES)
      expect(families, slug).toContain(color)
  })

  it('tells two of a family apart by their icon', () => {
    const looks = DEFAULT_CATEGORIES.filter(
      // The same gift card, received then lost: one icon on purpose.
      ({ slug }) => slug !== 'gift_card_lost',
    ).map(({ color, icon }) => `${color} ${icon}`)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('covers every group', () => {
    const kinds = new Set(DEFAULT_CATEGORIES.map((c) => c.kind))
    expect([...kinds].sort()).toEqual([...TRANSACTION_KINDS].sort())
  })
})
