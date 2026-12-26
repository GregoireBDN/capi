import { afterEach, describe, expect, it } from 'vitest'
import {
  SIDEBAR_PAGES_STORAGE_KEY,
  parseSidebarPages,
  saveSidebarPages,
} from './sidebar-pages'

describe('sidebar pages (#1475)', () => {
  afterEach(() => localStorage.clear())

  it('reads nothing, or anything that is not two lists, as no choice', () => {
    expect(parseSidebarPages(null)).toBeNull()
    expect(parseSidebarPages('oops')).toBeNull()
    expect(parseSidebarPages('null')).toBeNull()
    expect(parseSidebarPages('["/budget"]')).toBeNull()
    expect(parseSidebarPages('{"bar":["/budget"]}')).toBeNull()
  })

  it('keeps the paths of the stored lists only, in order', () => {
    expect(
      parseSidebarPages('{"bar":["/import",3,"/budget"],"menu":[]}'),
    ).toEqual({ bar: ['/import', '/budget'], menu: [] })
  })

  it('stores the lists in this browser and tells who listens', () => {
    let told = 0
    const listener = () => told++
    window.addEventListener('capi:sidebar-pages', listener)
    saveSidebarPages({ bar: ['/budget'], menu: ['/import'] })
    window.removeEventListener('capi:sidebar-pages', listener)
    expect(localStorage.getItem(SIDEBAR_PAGES_STORAGE_KEY)).toBe(
      '{"bar":["/budget"],"menu":["/import"]}',
    )
    expect(told).toBe(1)
  })
})
