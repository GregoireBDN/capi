import { describe, expect, it } from 'vitest'
import { figureSize, figureWidth, groupedAmount, typedFigure } from './figure'

/** With the thin spaces written as « _ ». */
const shown = (text: string) => groupedAmount(text).replace(/\u202f/g, '_')

describe('groupedAmount', () => {
  it('sets the thousands apart, never the decimals', () => {
    expect(shown('')).toBe('')
    expect(shown('600')).toBe('600')
    expect(shown('13800,5')).toBe('13_800,5')
    expect(shown('1234567')).toBe('1_234_567')
    // A price keeps every decimal.
    expect(shown('498,321234')).toBe('498,321234')
    expect(shown('abc')).toBe('abc')
  })
})

describe('typedFigure', () => {
  it('reads what is typed without its spaces', () => {
    expect(typedFigure('13\u202f800', '13\u202f8005')).toBe('138005')
    expect(typedFigure('13\u202f800', '13\u202f80')).toBe('1380')
    expect(typedFigure('', '1 234,5')).toBe('1234,5')
  })

  it('deletes the digit before a deleted space', () => {
    expect(typedFigure('13\u202f800', '13800')).toBe('1800')
    expect(typedFigure('1\u202f234\u202f567', '1\u202f234567')).toBe('123567')
  })
})

describe('the size of the figure', () => {
  it('shrinks as the figure grows', () => {
    expect(
      ['600', '1 093', '13 800', '1 234,56', '12 345,67'].map(figureSize),
    ).toEqual([80, 72, 72, 60, 46])
    expect(figureSize('0,100000000001')).toBe(34)
  })

  it('counts its real width: a comma and a space are narrow', () => {
    expect(figureWidth('')).toBe(figureWidth('0'))
    expect(figureWidth('600')).toBe(1.44)
    expect(figureWidth('42,10')).toBe(2.14)
    expect(figureWidth('1\u202f093')).toBe(2.09)
    expect(figureWidth('1\u00a0093')).toBe(2.05)
  })
})
