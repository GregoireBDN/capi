import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  readStoredThreshold,
  storeThreshold,
  THRESHOLD_STORAGE_KEY,
} from './threshold'

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('stored threshold', () => {
  it('defaults to 0 € and round-trips through localStorage', () => {
    expect(readStoredThreshold()).toBe(0)
    storeThreshold(-15_000)
    expect(window.localStorage.getItem(THRESHOLD_STORAGE_KEY)).toBe('-15000')
    expect(readStoredThreshold()).toBe(-15_000)
    window.localStorage.setItem(THRESHOLD_STORAGE_KEY, 'not a number')
    expect(readStoredThreshold()).toBe(0)
  })

  it('survives an unavailable storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(() => storeThreshold(5_000)).not.toThrow()
    expect(readStoredThreshold()).toBe(0)
  })
})
