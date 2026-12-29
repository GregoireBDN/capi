import { describe, expect, it } from 'vitest'
import { DOT_AT_FOOT, DOT_ON_I, DOT_RADIUS, LETTER_TOPS } from '@capi/shared/brand'
import { dotAt, LANDINGS, letterAt } from './hops'

const steps = (count: number) =>
  Array.from({ length: count + 1 }, (_, step) => step / count)

describe('dotAt', () => {
  it('leaves the foot of the « C » and stops over the « i »', () => {
    expect(dotAt(0, 0)).toMatchObject({ ...DOT_AT_FOOT, flat: 0 })
    const end = dotAt(1, 0)
    expect(end.x).toBeCloseTo(DOT_ON_I.x)
    expect(end.y).toBeCloseTo(DOT_ON_I.y)
    expect(end.flat).toBe(0)
  })

  it('stands on the « a », then on the « p », flattened', () => {
    const [onA, onP] = [dotAt(LANDINGS[0], 0), dotAt(LANDINGS[1], 0)]
    expect(onA.x).toBeCloseTo(LETTER_TOPS.a.x)
    expect(onA.y).toBeCloseTo(LETTER_TOPS.a.y - DOT_RADIUS)
    expect(onP.x).toBeCloseTo(LETTER_TOPS.p.x)
    expect(onP.y).toBeCloseTo(LETTER_TOPS.p.y - DOT_RADIUS)
    expect(onA.flat).toBeGreaterThan(0.2)
    expect(onP.flat).toBeGreaterThan(0.2)
  })

  it('leaves from where the waiting bounce had it', () => {
    expect(dotAt(0, 100).y).toBe(DOT_AT_FOOT.y - 100)
    expect(dotAt(LANDINGS[0], 100).y).toBeCloseTo(LETTER_TOPS.a.y - DOT_RADIUS)
  })

  it('goes on to the right and never jumps', () => {
    const way = steps(400).map((along) => dotAt(along, 0))
    way.slice(1).forEach((now, step) => {
      const before = way[step]
      expect(now.x).toBeGreaterThanOrEqual(before.x)
      expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(25)
    })
  })

  it('never goes through a letter it bounces on', () => {
    for (const along of steps(400)) {
      if (along < LANDINGS[0] || along > LANDINGS[1]) continue
      expect(dotAt(along, 0).y).toBeLessThanOrEqual(
        LETTER_TOPS.a.y - DOT_RADIUS + 1e-6,
      )
    }
  })

  it('falls under one gravity: a lower bounce is quicker', () => {
    const [first, second] = LANDINGS
    expect(first).toBeGreaterThan(second - first)
    expect(second - first).toBeGreaterThan(1 - second)
    expect(LANDINGS[2]).toBe(1)
  })
})

describe('letterAt', () => {
  it('is whole and in place when the dot lands on it', () => {
    for (const letter of [0, 1, 2]) {
      const now = letterAt(LANDINGS[letter], letter)
      expect(now.seen).toBe(1)
      expect(now.under).toBeCloseTo(0)
    }
  })

  it('is unseen until the dot flies to it', () => {
    expect(letterAt(0, 0).seen).toBe(0)
    expect(letterAt(LANDINGS[0], 1).seen).toBe(0)
    expect(letterAt(LANDINGS[1], 2).seen).toBe(0)
  })

  it('leaves the foot of the « C » free until the dot is over it', () => {
    // The « a » stands where the dot waits: it comes once the dot is up.
    const leaves = steps(400).find(
      (along) => dotAt(along, 0).y < LETTER_TOPS.a.y - DOT_RADIUS,
    )
    expect(leaves).toBeDefined()
    expect(letterAt(leaves ?? 0, 0).seen).toBe(0)
  })

  it('gives way under the dot, then comes back; the « i » is not hit', () => {
    expect(letterAt(LANDINGS[0] + 0.065, 0).under).toBeGreaterThan(20)
    expect(letterAt(LANDINGS[0] + 0.2, 0).under).toBeCloseTo(0)
    expect(letterAt(1, 2).under).toBeCloseTo(0)
  })
})
