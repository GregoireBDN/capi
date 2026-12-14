import { describe, expect, it } from 'vitest'

import { splitCents } from './answer-figure'

describe('AnswerFigure cents (#1089)', () => {
  it('splits the cents off a formatted amount, to write them at 60 %', () => {
    expect(splitCents('1 248,60 €')).toEqual(['1 248', ',60 €'])
    expect(splitCents('−16,99 €')).toEqual(['−16', ',99 €'])
    expect(splitCents('+3,5')).toEqual(['+3', ',5'])
  })

  it('leaves whole euros, counts and hidden amounts alone', () => {
    expect(splitCents('1 727 €')).toBeNull()
    expect(splitCents('5')).toBeNull()
    expect(splitCents('')).toBeNull()
    expect(splitCents('—')).toBeNull()
  })
})
