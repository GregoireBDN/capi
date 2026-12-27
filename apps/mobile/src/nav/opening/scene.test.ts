import { describe, expect, it } from 'vitest'
import { BOUNCE_MS, nextFloor, PAGE_MS, sceneAt } from './scene'

const GROUND = -86

describe('the opening, moment by moment (#1350)', () => {
  it('bounces beside the C while Capi waits, the word still hidden', () => {
    const floor = sceneAt(0, null, 'page')
    const top = sceneAt(BOUNCE_MS / 2, null, 'page')
    expect(floor.y).toBe(GROUND)
    expect(floor.tall).toBeLessThan(1)
    expect(top.y).toBeCloseTo(GROUND - 210)
    expect(top.letters.every((letter) => letter.shown === 0)).toBe(true)
    expect(sceneAt(BOUNCE_MS * 7, null, 'page')).toEqual(floor)
  })

  it('finishes its bounce before it leaves: never from mid-air', () => {
    expect(nextFloor(100)).toBe(BOUNCE_MS)
    expect(nextFloor(BOUNCE_MS)).toBe(BOUNCE_MS)
    const end = nextFloor(1000)
    expect(sceneAt(end - 1, end, 'page').slide).toBe(
      sceneAt(0, null, 'page').slide,
    )
    expect(sceneAt(end, end, 'page').y).toBeCloseTo(GROUND)
  })

  it('lands on the a, then the p, then stays over the i', () => {
    const at = (ms: number) => sceneAt(ms, 0, 'page')
    expect(at(380)).toMatchObject({ x: 700, y: -608 })
    expect(at(380).letters[0].shown).toBe(1)
    expect(at(380).letters[1].shown).toBe(0)
    expect(at(800)).toMatchObject({ x: 1142, y: -608 })
    expect(at(800).letters[2].shown).toBe(0)
    const home = at(PAGE_MS)
    expect(home).toMatchObject({ x: 1471, y: -661, wide: 1, tall: 1, slide: 0 })
    expect(home.letters).toEqual([
      { down: 0, shown: 1 },
      { down: 0, shown: 1 },
      { down: 0, shown: 1 },
    ])
    expect(home).toMatchObject({ leave: 1, done: true })
  })

  it('never jumps: two frames apart, the dot has moved a little', () => {
    let before = sceneAt(0, 0, 'page')
    for (let ms = 8; ms <= PAGE_MS; ms += 8) {
      const now = sceneAt(ms, 0, 'page')
      expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(60)
      before = now
    }
  })

  it('a letter gives under the dot, then comes back', () => {
    expect(sceneAt(380 + 96, 0, 'page').letters[0].down).toBeCloseTo(26)
    expect(sceneAt(380 + 320, 0, 'page').letters[0].down).toBe(0)
  })

  it('runs out of breath and greys when Capi got no answer', () => {
    const at = (ms: number) => sceneAt(ms, 0, 'error')
    expect(at(250).y).toBeCloseTo(GROUND - 110)
    expect(at(250).grey).toBe(0)
    expect(at(980 + 260)).toMatchObject({ y: GROUND, grey: 1, leave: 0 })
    expect(at(980 + 260 + 200 + 300)).toMatchObject({ leave: 1, done: true })
    expect(at(2000).letters.every((letter) => letter.shown === 0)).toBe(true)
  })
})
