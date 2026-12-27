import { describe, expect, it } from 'vitest'
import { menuUnder, pagesOverMenu } from './menu-under'

describe('menuUnder', () => {
  it('leaves a stack that starts with the Menu alone', () => {
    expect(
      menuUnder({ index: 1, routes: [{ name: 'menu' }, { name: 'import' }] }),
    ).toBeNull()
  })

  it('puts the Menu under a page opened from elsewhere', () => {
    const page = { name: 'import/[importId]', key: 'a', params: { id: '1' } }
    expect(menuUnder({ key: 'stack', index: 0, routes: [page] })).toEqual({
      key: 'stack',
      index: 1,
      routes: [{ name: 'menu' }, page],
    })
  })

  it('keeps the page in sight when several were open', () => {
    const next = menuUnder({
      index: 1,
      routes: [{ name: 'accounts/index' }, { name: 'crypto' }],
    })
    expect(next?.index).toBe(2)
    expect(next?.routes.map(({ name }) => name)).toEqual([
      'menu',
      'accounts/index',
      'crypto',
    ])
  })
})

describe('pagesOverMenu', () => {
  it('counts the pages over the Menu', () => {
    expect(pagesOverMenu({ index: 2 })).toBe(2)
    expect(pagesOverMenu({ index: 0 })).toBe(0)
    // The Menu was never opened: its stack is not there yet.
    expect(pagesOverMenu(undefined)).toBe(0)
  })
})
