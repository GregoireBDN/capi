import { describe, expect, it } from 'vitest'
import { keySlot, movePage, slotOf } from './page-lists'

const lists = { bar: ['a', 'b', 'c'], menu: ['x', 'y'] }

describe('movePage (#1475)', () => {
  it('moves a page inside its list', () => {
    expect(movePage(lists, 'a', { list: 'bar', index: 2 }).bar).toEqual([
      'b',
      'c',
      'a',
    ])
  })

  it('moves a page to a place of the other list', () => {
    expect(movePage(lists, 'b', { list: 'menu', index: 1 })).toEqual({
      bar: ['a', 'c'],
      menu: ['x', 'b', 'y'],
    })
  })

  it('keeps the place inside the list', () => {
    expect(movePage(lists, 'x', { list: 'bar', index: 99 }).bar).toEqual([
      'a',
      'b',
      'c',
      'x',
    ])
  })

  it('never duplicates nor loses a page', () => {
    const next = movePage(lists, 'y', { list: 'bar', index: 0 })
    expect([...next.bar, ...next.menu].sort()).toEqual(
      [...lists.bar, ...lists.menu].sort(),
    )
  })
})

describe('keySlot (#1475)', () => {
  it('finds a page', () => {
    expect(slotOf(lists, 'y')).toEqual({ list: 'menu', index: 1 })
    expect(slotOf(lists, 'nope')).toBeNull()
  })

  it('moves one place up or down, never past the ends', () => {
    expect(keySlot(lists, 'b', 'ArrowUp')).toEqual({ list: 'bar', index: 0 })
    expect(keySlot(lists, 'b', 'ArrowDown')).toEqual({ list: 'bar', index: 2 })
    expect(keySlot(lists, 'a', 'ArrowUp')).toBeNull()
    expect(keySlot(lists, 'y', 'ArrowDown')).toBeNull()
  })

  it('sends a page to the end of the other list', () => {
    expect(keySlot(lists, 'a', 'ArrowRight')).toEqual({
      list: 'menu',
      index: 2,
    })
    expect(keySlot(lists, 'x', 'ArrowLeft')).toEqual({ list: 'bar', index: 3 })
    expect(keySlot(lists, 'a', 'ArrowLeft')).toBeNull()
    expect(keySlot(lists, 'a', 'Enter')).toBeNull()
  })
})
