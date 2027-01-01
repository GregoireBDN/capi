import { describe, expect, it } from 'vitest'
import {
  colorName,
  hueAt,
  hueName,
  isFreeColor,
  turned,
  WHEEL_TONES,
  wheelArcs,
  wheelColor,
  wheelPoint,
  wheelSpot,
} from './color-wheel'
import { CATEGORY_PALETTE } from './palette'

const HUES = Array.from({ length: 72 }, (_, index) => index * 5)
const TONES = WHEEL_TONES.map((_, tone) => tone)

describe('the colour wheel (#1519)', () => {
  it('names a swatch by its own name, a free colour by its hue', () => {
    expect(colorName('#8a8f9c')).toBe('Gris')
    expect(colorName('#1baf7a')).toBe('Vert d’eau')
    expect(colorName(wheelColor({ hue: 300, tone: 4 }))).toBe('Violet')
  })

  it('gives colours the API keeps, one a place', () => {
    const colors = HUES.flatMap((hue) =>
      TONES.map((tone) => wheelColor({ hue, tone })),
    )
    for (const color of colors) expect(color).toMatch(/^#[0-9a-f]{6}$/)
    expect(new Set(colors).size).toBe(colors.length)
  })

  it('finds a colour it gave where it was', () => {
    for (const hue of HUES)
      for (const tone of TONES) {
        const spot = wheelSpot(wheelColor({ hue, tone }))
        expect(spot.tone).toBe(tone)
        const gap = Math.abs(spot.hue - hue)
        expect(Math.min(gap, 360 - gap)).toBeLessThanOrEqual(1)
      }
  })

  it('opens on the hue of a swatch, or of any colour the web gave', () => {
    const names = (color: string) => hueName(wheelSpot(color).hue)
    expect(names('#2a78d6')).toBe('Bleu')
    expect(names('#eb6834')).toBe('Orange')
    expect(names('#15803d')).toBe('Vert')
    expect(wheelSpot('#000000').tone).toBe(TONES.length - 1)
    expect(wheelSpot('#ffffff').tone).toBe(0)
    expect(wheelSpot('var(--chart-1)')).toEqual({ hue: 0, tone: 2 })
  })

  it('reads the hue under a finger, clockwise from the top', () => {
    expect(hueAt(150, 0, 300)).toBe(0)
    expect(hueAt(300, 150, 300)).toBe(90)
    expect(hueAt(150, 300, 300)).toBe(180)
    expect(hueAt(0, 150, 300)).toBe(270)
    for (const hue of HUES) {
      const { x, y } = wheelPoint(hue, 127, 300)
      expect(hueAt(x, y, 300)).toBe(hue)
    }
  })

  it('goes round', () => {
    expect(turned(-10)).toBe(350)
    expect(turned(359.8)).toBe(0)
    expect(hueName(-5)).toBe(hueName(355))
  })

  it('draws the whole ring', () => {
    expect(wheelArcs(300, 46)).toHaveLength(120)
  })

  it('knows a swatch from a free colour', () => {
    expect(isFreeColor(CATEGORY_PALETTE[0].value)).toBe(false)
    expect(isFreeColor('#123456')).toBe(true)
    expect(isFreeColor(null)).toBe(false)
  })
})
