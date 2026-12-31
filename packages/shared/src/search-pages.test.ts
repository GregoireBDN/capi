import { describe, expect, it } from 'vitest'
import { searchEverything } from './search-everything'
import { SEARCH_PAGES, searchPages } from './search-pages'

const allOn = () => true

describe('searchPages', () => {
  it('names every page once', () => {
    const paths = SEARCH_PAGES.map((page) => page.path)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('leaves out the pages of a module switched off', () => {
    const pages = searchPages((id) => id !== 'subscriptions')
    const ids = pages.map((page) => page.id)
    expect(ids).not.toContain('/subscriptions')
    expect(ids).not.toContain('/subscriptions/year')
    expect(ids).toContain('/budget')
    expect(searchEverything(pages, 'abonn')).toEqual([])
  })

  it('leaves out the pages the app does not have', () => {
    const pages = searchPages(allOn, (path) => path !== '/settings/cars')
    expect(pages.map((page) => page.id)).not.toContain('/settings/cars')
  })

  it('finds a page by another word for it', () => {
    const found = searchEverything(searchPages(allOn), 'mot de passe')
    expect(found[0]?.items.map((page) => page.id)).toEqual([
      '/settings/security',
    ])
  })

  it('finds the theme in Compte (#1858)', () => {
    const found = searchEverything(searchPages(allOn), 'apparence')
    expect(found[0]?.items.map((page) => page.id)).toEqual([
      '/settings/account',
    ])
  })
})
