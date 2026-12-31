import { describe, expect, it } from 'vitest'
import { answerRow } from './answer-row'

const about = { link: { operations: { month: null } } }
const row = {
  kind: 'category',
  name: 'Courses',
  amountCents: 1_250,
  date: null,
}

describe('answerRow', () => {
  it('draws the day of an operation on its mark, never under it', () => {
    expect(
      answerRow(
        { ...row, kind: 'operation', date: '2026-12-05' },
        about,
        '2026',
      ),
    ).toMatchObject({
      day: { day: '5', month: 'déc.' },
      isFact: false,
      under: null,
      spoken: expect.stringMatching(/^Courses, 5 déc\., 12,50\s€$/) as string,
    })
  })

  it('says an estimate without its cents', () => {
    expect(
      answerRow(
        { ...row, kind: 'forecast', amountCents: -45_000, wholeEuros: true },
        about,
      ).value,
    ).toMatch(/^-450\s€$/)
  })

  it('writes any other day under the name', () => {
    expect(
      answerRow(
        { ...row, kind: 'document', date: '2026-12-05' },
        about,
        '2026',
      ),
    ).toMatchObject({ day: null, under: '5 déc.' })
  })

  it('says what is no amount in its place', () => {
    expect(
      answerRow(
        {
          kind: 'fact',
          name: 'Au compteur',
          amountCents: null,
          date: null,
          words: '84 210 km',
          detail: '9 décembre',
        },
        about,
      ),
    ).toEqual({
      day: null,
      isFact: true,
      under: '9 décembre',
      value: '84 210 km',
      spoken: 'Au compteur, 9 décembre, 84 210 km',
    })
    expect(answerRow({ ...row, amountCents: null }, about).value).toBeNull()
  })
})
