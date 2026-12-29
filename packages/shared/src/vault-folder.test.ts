import { describe, expect, it } from 'vitest'
import {
  VAULT_ARRIVAL_MS,
  VAULT_FOLDER_HEIGHT,
  VAULT_SHEET,
  VAULT_SHEETS,
  flyDelay,
  flyMouth,
  flyNarrow,
  justArrived,
} from './vault-folder'

describe('the vault folder', () => {
  it('plays the flight only right after the yes', () => {
    expect(justArrived(null, 1_000)).toBe(false)
    expect(justArrived(1_000, 1_000 + VAULT_ARRIVAL_MS - 1)).toBe(true)
    expect(justArrived(1_000, 1_000 + VAULT_ARRIVAL_MS)).toBe(false)
  })

  it('lets the blocks leave closer and closer, never in a queue', () => {
    const gaps = [1, 2, 3, 4, 5, 6].map((i) => flyDelay(i) - flyDelay(i - 1))
    expect(flyDelay(0)).toBe(0)
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a))
    expect(gaps.every((gap) => gap > 0)).toBe(true)
    expect(flyDelay(40)).toBe(flyDelay(6))
  })

  it("starts a block at a sheet's width, never wider than itself", () => {
    expect(flyNarrow(VAULT_SHEET.width * 4)).toBe(0.25)
    expect(flyNarrow(100)).toBe(1)
    expect(flyNarrow(0)).toBe(1)
  })

  it('keeps every sheet inside the closed folder', () => {
    for (const { rest, peek } of VAULT_SHEETS)
      for (const lift of [rest, peek])
        expect(VAULT_SHEET.top + lift + VAULT_SHEET.height).toBeLessThan(
          VAULT_FOLDER_HEIGHT,
        )
  })

  it("shows each sheet's whole head above the next one, once out", () => {
    const { disc } = VAULT_SHEET
    const tops = VAULT_SHEETS.map((sheet) => sheet.out)
    for (const i of [1, 2])
      expect((tops[i] ?? 0) - (tops[i - 1] ?? 0)).toBeGreaterThan(
        disc.top + disc.size,
      )
  })

  it('lets each block leave its own sheet, the rest the front one', () => {
    expect(flyMouth(0)).toBe(flyMouth(1))
    expect(flyMouth(1)).toBeLessThan(flyMouth(2))
    expect(flyMouth(2)).toBeLessThan(flyMouth(3))
    expect(flyMouth(9)).toBe(flyMouth(3))
  })
})
