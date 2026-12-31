import { describe, expect, it } from 'vitest'
import {
  SWITCH_LINE,
  SWITCH_ROUND_MS,
  SWITCH_STILL,
  switchSceneAt,
} from './switch-scene'

describe('switchSceneAt', () => {
  it('starts closed and off, without the finger', () => {
    expect(switchSceneAt(0)).toMatchObject({
      edit: 0,
      open: 0,
      on: 0,
      finger: 0,
    })
  })

  it('presses « Modifier », then the arrow, then the switch', () => {
    expect(switchSceneAt(1340)).toMatchObject({ edit: 0, open: 0, press: 1 })
    const arrow = switchSceneAt(2740)
    expect(arrow).toMatchObject({ edit: 1, open: 0, on: 0, press: 1 })
    expect(arrow.y).toBeLessThan(SWITCH_LINE)
    const toggle = switchSceneAt(4240)
    expect(toggle).toMatchObject({ edit: 1, open: 1, on: 0, press: 1 })
    expect(toggle.y).toBeGreaterThan(SWITCH_LINE)
    expect(switchSceneAt(4550).on).toBe(1)
  })

  it('plays again from the start, and rests on its end', () => {
    expect(switchSceneAt(SWITCH_ROUND_MS)).toEqual(switchSceneAt(0))
    expect(SWITCH_STILL).toMatchObject({
      edit: 1,
      open: 1,
      on: 1,
      finger: 0,
    })
  })
})
