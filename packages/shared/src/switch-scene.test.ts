import { describe, expect, it } from 'vitest'
import {
  SWITCH_LINE,
  SWITCH_ROUND_MS,
  SWITCH_STILL,
  switchSceneAt,
} from './switch-scene'

describe('switchSceneAt', () => {
  it('starts closed and off, without the finger', () => {
    expect(switchSceneAt(0)).toMatchObject({ open: 0, on: 0, finger: 0 })
  })

  it('presses the arrow before opening, the switch before turning on', () => {
    const arrow = switchSceneAt(1340)
    expect(arrow).toMatchObject({ open: 0, on: 0, press: 1 })
    expect(arrow.y).toBeLessThan(SWITCH_LINE)
    const toggle = switchSceneAt(2840)
    expect(toggle).toMatchObject({ open: 1, on: 0, press: 1 })
    expect(toggle.y).toBeGreaterThan(SWITCH_LINE)
    expect(switchSceneAt(3150).on).toBe(1)
  })

  it('plays again from the start, and rests on its end', () => {
    expect(switchSceneAt(SWITCH_ROUND_MS)).toEqual(switchSceneAt(0))
    expect(SWITCH_STILL).toMatchObject({ open: 1, on: 1, finger: 0 })
  })
})
