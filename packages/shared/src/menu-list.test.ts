import { describe, expect, it } from 'vitest'
import { menuBlocks, menuLook } from './menu-list'
import type { MenuPath } from './menu-list'

const blocks = (...paths: MenuPath[]) =>
  menuBlocks(paths, (path) => path).map(({ tone, items }) => [tone, ...items])

describe('menuBlocks', () => {
  it('puts the pages of one block in one card, one colour each', () => {
    expect(
      blocks(
        '/subscriptions',
        '/month-review',
        '/accounts',
        '/owed',
        '/import',
        '/assistants',
      ),
    ).toEqual([
      ['pink', '/subscriptions', '/month-review'],
      ['blue', '/accounts', '/owed'],
      ['violet', '/import', '/assistants'],
    ])
  })

  it('leaves no empty block', () => {
    expect(blocks('/import')).toEqual([['violet', '/import']])
    expect(blocks()).toEqual([])
  })

  it('keeps an order that mixes the blocks', () => {
    expect(blocks('/import', '/accounts', '/documents')).toEqual([
      ['violet', '/import'],
      ['blue', '/accounts'],
      ['violet', '/documents'],
    ])
  })
})

describe('menuLook', () => {
  it('shows « Bilans » the same when it opens the year', () => {
    expect(menuLook('/year-review')).toEqual(menuLook('/month-review'))
  })
})
