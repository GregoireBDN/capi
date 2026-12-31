import { describe, expect, it } from 'vitest'
import {
  FEEDBACK_TAB,
  pulledTo,
  pullOpens,
  springAfter,
  tabScene,
} from './feedback-tab'
import type { SpringState } from './feedback-tab'

/** Every frame of a move, from one end to the other. */
function played(to: 0 | 1): SpringState[] {
  const states: SpringState[] = [{ at: 1 - to, speed: 0 }]
  while (states.at(-1)!.at !== to && states.length < 200)
    states.push(springAfter(states.at(-1)!, to, 1 / 60))
  return states
}

describe('the testers’ tab (#1845)', () => {
  it('is a small drop without words, asleep', () => {
    const { path, label, icon } = tabScene(0)
    expect(path).toContain('L-20 ')
    expect(label.opacity).toBe(0)
    expect(icon.scale).toBe(0.6)
  })

  it('shows its words once stretched', () => {
    const { path, label, icon } = tabScene(1)
    expect(path).toContain('L-134 ')
    expect(label.opacity).toBe(1)
    // The icon before the words.
    expect(icon.x).toBeLessThan(label.x)
  })

  it('never runs over its words on the way', () => {
    for (let open = 0; open <= 1; open += 0.05) {
      const { icon, label } = tabScene(open)
      const end = icon.x + (FEEDBACK_TAB.icon / 2) * icon.scale
      if (label.opacity > 0) expect(end).toBeLessThan(label.x)
    }
  })

  it('goes a little past its length, never past its height', () => {
    expect(tabScene(1.1).label.x).toBeLessThan(tabScene(1).label.x)
    expect(tabScene(1.1).icon.scale).toBe(tabScene(1).icon.scale)
    expect(tabScene(-0.05).path).toBe(tabScene(0).path)
  })

  it('stretches with a small bounce, and goes back without one', () => {
    const open = played(1)
    const close = played(0)
    expect(open.at(-1)).toEqual({ at: 1, speed: 0 })
    expect(close.at(-1)).toEqual({ at: 0, speed: 0 })
    expect(Math.max(...open.map(({ at }) => at))).toBeGreaterThan(1.01)
    expect(Math.min(...close.map(({ at }) => at))).toBeGreaterThan(-0.01)
    // Both are over within a second.
    expect(open.length).toBeLessThan(60)
    expect(close.length).toBeLessThan(60)
  })

  it('follows the finger to its length, then resists', () => {
    // Its tip goes as far as the finger does.
    expect(pulledTo(0, 57)).toBe(0.5)
    expect(pulledTo(0.5, 57)).toBe(1)
    expect(pulledTo(0, -30)).toBe(0)
    const [far, further] = [pulledTo(0, 214), pulledTo(0, 390)]
    expect(far).toBeGreaterThan(1)
    expect(further).toBeGreaterThan(far)
    expect(further).toBeLessThan(1.6)
  })

  it('opens once pulled half way, or thrown', () => {
    expect(pullOpens(0.6, 0)).toBe(true)
    expect(pullOpens(0.4, 0)).toBe(false)
    expect(pullOpens(0.2, 900)).toBe(true)
    // Thrown back to the edge, it stays shut however far it was.
    expect(pullOpens(0.9, -900)).toBe(false)
    expect(pullOpens(0.02, 900)).toBe(false)
  })
})
