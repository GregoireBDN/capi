import { describe, expect, it } from 'vitest'
import {
  VAULT_ARRIVAL_MS,
  VAULT_SHEET_WIDTH,
  flyDelay,
  flyNarrow,
  flyTilt,
  justArrived,
} from './vault-folder'

describe('the vault folder', () => {
  it('plays the flight only right after the yes', () => {
    expect(justArrived(null, 1_000)).toBe(false)
    expect(justArrived(1_000, 1_000 + VAULT_ARRIVAL_MS - 1)).toBe(true)
    expect(justArrived(1_000, 1_000 + VAULT_ARRIVAL_MS)).toBe(false)
  })

  it('tilts flying blocks one side then the other', () => {
    expect(flyTilt(0)).toBe(-flyTilt(1))
    expect(flyTilt(2)).toBe(flyTilt(0))
  })

  it('lets the blocks leave closer and closer, never in a queue', () => {
    const gaps = [1, 2, 3, 4, 5, 6].map((i) => flyDelay(i) - flyDelay(i - 1))
    expect(flyDelay(0)).toBe(0)
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a))
    expect(gaps.every((gap) => gap > 0)).toBe(true)
    expect(flyDelay(40)).toBe(flyDelay(6))
  })

  it("starts a block at a sheet's width, never wider than itself", () => {
    expect(flyNarrow(VAULT_SHEET_WIDTH * 4)).toBe(0.25)
    expect(flyNarrow(100)).toBe(1)
    expect(flyNarrow(0)).toBe(1)
  })
})
