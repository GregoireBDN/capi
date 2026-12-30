import { describe, expect, it } from 'vitest'
import {
  billSlices,
  cutBar,
  keyBar,
  marginSlices,
  planBar,
  rowBar,
} from './figure-bar'

const plain = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' ')) as T

describe('the bar under a figure (#1691)', () => {
  it('says what a budget already paid and what it leaves', () => {
    expect(plain(planBar('expense', 80_00, 56_00))).toEqual({
      share: 0.7,
      said: '56 € payés',
      rest: 'reste 24 €',
      over: false,
    })
    expect(plain(planBar('expense', 50_00, 56_00))).toEqual({
      share: 1,
      said: '56 € payés',
      rest: '6 € de trop',
      over: true,
    })
  })

  it('holds with nothing paid, a refund, or no target yet', () => {
    expect(planBar('expense', 80_00, 0).share).toBe(0)
    expect(planBar('expense', 80_00, -5_00).said).toBe('Rien de payé')
    expect(planBar('income', 80_00, 0).said).toBe('Rien de reçu')
    expect(planBar('expense', 0, 0)).toMatchObject({ share: 0, over: false })
    expect(planBar('income', 80_00, 80_00)).toMatchObject({
      share: 1,
      rest: '',
    })
    // Nothing typed yet: only what is paid is said.
    expect(planBar('expense', 0, 5_00)).toMatchObject({
      share: 0,
      rest: '',
      over: false,
    })
  })

  it('never warns of an income above its plan', () => {
    expect(plain(planBar('income', 2_000_00, 2_100_00))).toMatchObject({
      said: '2 100 € reçus',
      rest: '100 € de plus',
      over: false,
    })
  })

  it('counts what was found to reduce', () => {
    expect(plain(cutBar(73_50, 53_50))).toMatchObject({
      said: '20 € trouvés',
      rest: 'encore 53,50 €',
    })
    expect(cutBar(73_50, 0)).toMatchObject({ share: 1, rest: '' })
  })

  it('says how much of the key is shared out', () => {
    expect(plain(keyBar(3_500))).toMatchObject({
      share: 0.65,
      said: '65 % répartis',
      rest: 'libre 35 %',
    })
    expect(keyBar(0).rest).toBe('')
  })

  it('says the margin beside what is planned', () => {
    const texts = (margin: number) =>
      marginSlices(1_630_00, margin).map(({ text, mine }) => [
        plain(text),
        mine,
      ])
    expect(texts(163_00)).toEqual([
      ['1 630 € prévus', false],
      ['163 € de marge', true],
    ])
    expect(texts(0)).toEqual([['1 630 € prévus', false]])
  })

  const bill = { billCents: 60_00, me: 'Toi', payer: 'Alex' }
  const texts = (people: number | null, mineCents: number) =>
    plain(billSlices({ ...bill, people, mineCents }).map(({ text }) => text))

  it('cuts a bill in as many slices as people', () => {
    expect(texts(2, 30_00)).toEqual(['Toi 30 €', 'Alex 30 €'])
    expect(texts(3, 20_00)).toEqual(['Toi 20 €', '20 €', '20 €'])
    expect(texts(4, 15_00)).toEqual(['Toi', '15 €', '15 €', '15 €'])
    expect(texts(6, 10_00)).toEqual(['Toi', '', '', '', '', ''])
  })

  it('cuts it in two once my part is typed', () => {
    expect(
      plain(billSlices({ ...bill, people: null, mineCents: 12_00 })),
    ).toEqual([
      { size: 12_00, text: 'Toi', mine: true },
      { size: 48_00, text: '48 €', mine: false },
    ])
    expect(texts(null, 0)).toEqual(['60 €'])
    expect(texts(null, 60_00)).toEqual(['Toi'])
  })
})

describe('the bar of a row (#1814)', () => {
  it('says what is paid and what is left, as amounts alone', () => {
    expect(plain(rowBar({ doneCents: 312_00, targetCents: 450_00 }))).toEqual({
      share: 312 / 450,
      said: '312 €',
      rest: '138 €',
      over: false,
      coming: 0,
    })
  })

  it('still says 0 € with nothing paid, and nothing left once reached', () => {
    const none = rowBar({ doneCents: 0, targetCents: 150_00 })
    expect(plain(none.said)).toBe('0 €')
    expect(none.share).toBe(0)
    expect(rowBar({ doneCents: 80_00, targetCents: 80_00 }).rest).toBe('')
  })

  it('draws what is to come after the fill, never past the end', () => {
    expect(
      rowBar({ doneCents: 45_00, targetCents: 120_00, toComeCents: 30_00 })
        .coming,
    ).toBe(0.25)
    expect(
      rowBar({ doneCents: 100_00, targetCents: 120_00, toComeCents: 90_00 })
        .coming,
    ).toBeCloseTo(1 / 6)
  })

  it('is full and amber once over, the pill says by how much', () => {
    expect(
      plain(rowBar({ doneCents: 83_00, targetCents: 80_00, over: true })),
    ).toEqual({ share: 1, said: '83 €', rest: '', over: true })
  })

  it('takes what is left as given when envelopes paid a part', () => {
    expect(
      plain(
        rowBar({ doneCents: 20_00, targetCents: 50_00, leftCents: 40_00 }).rest,
      ),
    ).toBe('40 €')
  })
})
