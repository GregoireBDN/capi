import { describe, expect, it } from 'vitest'
import { VAULT_ARRIVAL_MS, flyTilt, justArrived } from './vault-folder'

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
})
