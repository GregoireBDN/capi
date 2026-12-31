import { describe, expect, it } from 'vitest'
import { TESTER_SIGN_UP } from './privacy'
import { FIRST_SCENE, PHONE, sceneAt, stillScene, wayPath } from './tester-dot'
import type { DotScene } from './tester-dot'

const FRAME = 1000 / 60

/** The largest move of the dot between two frames of an act. */
function largestJump(act: number, long: number, from?: DotScene) {
  let last = sceneAt(act, 0, from)
  let largest = 0
  for (let ms = FRAME; ms < long; ms += FRAME) {
    const now = sceneAt(act, ms, from)
    largest = Math.max(largest, Math.hypot(now.x - last.x, now.y - last.y))
    last = now
  }
  return largest
}

describe('the dot a tester follows (#1693)', () => {
  it('has one act a screen', () => {
    for (const [act] of TESTER_SIGN_UP.steps.entries())
      expect(sceneAt(act, 0)).toEqual(FIRST_SCENE)
  })

  it('never jumps, its loops included', () => {
    expect(largestJump(0, 20_000)).toBeLessThan(45)
    expect(largestJump(1, 30_000, stillScene(0))).toBeLessThan(25)
    expect(largestJump(2, 5_000, stillScene(1))).toBeLessThan(25)
    expect(largestJump(3, 20_000, stillScene(2))).toBeLessThan(25)
  })

  it('goes on from wherever « Suivant » found it', () => {
    const left = sceneAt(1, 5_432, stillScene(0))
    expect(sceneAt(2, 0, left)).toEqual(left)
  })

  it('lands on the « i », is stopped by the step, then hides the amount', () => {
    const name = stillScene(0)
    expect(name).toMatchObject({ name: 1, way: 0, amount: 0, lock: 0 })
    const step = stillScene(1)
    expect(step).toMatchObject({ name: 0, way: 1, low: 0 })
    expect(step.x + step.r).toBeLessThan(215)
    expect(stillScene(2)).toMatchObject({ amount: 0, lock: 1, shut: 1 })
  })

  it('shows the amount before it is hidden', () => {
    expect(sceneAt(2, 1_100, stillScene(1))).toMatchObject({
      amount: 1,
      lock: 0,
    })
  })

  it('touches the tab before it stretches, then says thank you', () => {
    const from = stillScene(2)
    const { tab } = PHONE
    const touching = sceneAt(3, 1_490, from)
    expect(touching.tab).toBe(0)
    // Against the tab, asleep: 20 wide.
    expect(touching.x + touching.r).toBeGreaterThan(tab.x - 20 * tab.scale)
    expect(stillScene(3)).toMatchObject({ phone: 1, tab: 1, sheet: 0, sent: 0 })
    expect(sceneAt(3, 4_000, from)).toMatchObject({ sheet: 1, tab: 0 })
    expect(sceneAt(3, 6_500, from)).toMatchObject({ sheet: 0, sent: 1 })
  })

  it('starts the tab again as it first played it', () => {
    const from = stillScene(2)
    const loop = 7_840 - 620
    expect(sceneAt(3, 1_800 + loop, from)).toEqual(sceneAt(3, 1_800, from))
  })

  it('finds the same way ahead after each step', () => {
    const next = wayPath({ low: 1, gone: 260 })
    // The first step, now level, has gone by; the second is where it was.
    expect(next).toContain('H215V205H475V120')
    expect(wayPath({ low: 0, gone: 0 })).toContain('H215V205H475V120')
  })
})
