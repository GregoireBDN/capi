import { describe, expect, it } from 'vitest'
import {
  LEAVE,
  leaveLength,
  leaveMs,
  leavePulled,
  leaves,
  leaveWay,
} from './feedback-leave'

const SCREEN = { width: 390, height: 844 }
const PICTURE = { x: 18, y: 120, width: 150, height: 325 }

describe('leaving « Un retour » with the finger', () => {
  it('leaves to the right or down, never up nor to the left', () => {
    expect(leaveWay(4, 6)).toBeNull()
    expect(leaveWay(14, 5)).toBe('right')
    expect(leaveWay(-5, 14)).toBe('down')
    expect(leaveWay(-14, 5)).toBe(false)
    expect(leaveWay(3, -20)).toBe(false)
  })

  it('takes the picture’s edge to the screen’s, with the finger', () => {
    const right = leaveLength('right', PICTURE, SCREEN)
    expect(right).toBe(390 - 18 - 150)
    expect(leaveLength('down', PICTURE, SCREEN)).toBe(844 - 120 - 325)
    expect(leavePulled(0, right / 2, right)).toBe(0.5)
    expect(leavePulled(0.2, -200, right)).toBe(0)
    expect(leavePulled(0.8, 200, right)).toBe(1)
    // A picture that nearly fills the screen still has some way to go.
    const wide = { ...PICTURE, width: 350 }
    expect(leaveLength('right', wide, SCREEN)).toBe(LEAVE.shortest)
  })

  it('leaves past a third of the way or thrown, and stays otherwise', () => {
    expect(leaves(0.2, 222)).toBe(false)
    expect(leaves(0.4, 222)).toBe(true)
    expect(leaves(0.31, 400)).toBe(true)
    expect(leaves(0.1, 222, 700)).toBe(true)
    // A shaky tap, and a finger that changed its mind.
    expect(leaves(0.02, 222, 700)).toBe(false)
    expect(leaves(0.8, 222, -700)).toBe(false)
  })

  it('ends no slower than the finger, and never drags on', () => {
    expect(leaveMs(0.4, 222, 0)).toBeGreaterThan(leaveMs(0.4, 222, 3000))
    expect(leaveMs(0, 400, 0)).toBeLessThanOrEqual(380)
    expect(leaveMs(1, 222, 0)).toBeGreaterThanOrEqual(180)
  })
})
