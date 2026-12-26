import { afterEach, describe, expect, it } from 'vitest'
import {
  SIDEBAR_PAGES_STORAGE_KEY,
  parseSidebarPages,
  saveSidebarPages,
} from './sidebar-pages'

describe('sidebar pages (#1475)', () => {
  afterEach(() => localStorage.clear())

  it('reads nothing, or anything that is not a list, as no choice', () => {
    expect(parseSidebarPages(null)).toBeNull()
    expect(parseSidebarPages('oops')).toBeNull()
    expect(parseSidebarPages('{"a":1}')).toBeNull()
  })

  it('keeps the paths of a stored list only', () => {
    expect(parseSidebarPages('["/budget",3,"/import"]')).toEqual([
      '/budget',
      '/import',
    ])
    expect(parseSidebarPages('[]')).toEqual([])
  })

  it('stores the list in this browser and tells who listens', () => {
    let told = 0
    const listener = () => told++
    window.addEventListener('capi:sidebar-pages', listener)
    saveSidebarPages(['/budget'])
    window.removeEventListener('capi:sidebar-pages', listener)
    expect(localStorage.getItem(SIDEBAR_PAGES_STORAGE_KEY)).toBe('["/budget"]')
    expect(told).toBe(1)
  })
})
