import { describe, expect, it } from 'vitest'
import {
  currentRate,
  formatRate,
  interestBar,
  parseRate,
  rateDraft,
  rateFacts,
  rateSince,
  rateStep,
  saysNothingNew,
} from './savings-interest'

/** Every kind of space as a plain one. */
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('a rate', () => {
  it('is written with the decimals it has', () => {
    expect([300, 170, 245, 5].map((bps) => plain(formatRate(bps)))).toEqual([
      '3 %',
      '1,7 %',
      '2,45 %',
      '0,05 %',
    ])
  })

  it('is read without a float, up to 20 %', () => {
    expect(['1,7', '2.45', '20', '20,01', ''].map(parseRate)).toEqual([
      170,
      245,
      2_000,
      null,
      null,
    ])
  })

  it('moves by a tenth, between 0 and 20 %', () => {
    const moved: string[] = []
    rateStep('1,7', (text) => moved.push(text)).onStep(1)
    rateStep('0,05', (text) => moved.push(text)).onStep(-1)
    expect(moved).toEqual(['1,8', '0'])
    expect(rateStep('20', () => {}).more.off).toBe(true)
    expect(rateStep('', () => {}).less.off).toBe(true)
  })

  it('says what it brings in a year', () => {
    const value = (cents: number | null, text: string) =>
      plain(rateFacts(cents, text)[0].value)
    expect(value(840_000, '1,7')).toBe('+143 €')
    expect(value(840_000, '')).toBe('—')
    expect(value(null, '1,7')).toBe('—')
  })
})

describe('the rate shown and edited', () => {
  const rates = [
    { effectiveFrom: '2027-02-01', bps: 260 },
    { effectiveFrom: '2026-08-01', bps: 170 },
  ]

  it('is the one that applies today, or the first to come', () => {
    expect(currentRate(rates, '2027-01-02').bps).toBe(170)
    expect(currentRate(rates, '2027-02-01').bps).toBe(260)
    expect(currentRate(rates, '2026-07-01').bps).toBe(170)
  })

  it('starts on a day that leaves the months before alone', () => {
    expect(rateDraft([], '2027-06-15')).toEqual({ rate: '', day: '2027-01-01' })
    expect(rateDraft(rates, '2027-01-20')).toEqual({
      rate: '1,7',
      day: '2027-01-01',
    })
    expect(rateDraft(rates, '2027-02-20').day).toBe('2027-02-01')
  })

  it('has nothing to save while the day already has that rate', () => {
    expect(saysNothingNew(rates, '2027-01-01', 170)).toBe(true)
    expect(saysNothingNew(rates, '2027-01-01', 180)).toBe(false)
    expect(saysNothingNew(rates, '2026-01-01', 170)).toBe(false)
    expect(saysNothingNew([], '2027-01-01', 170)).toBe(false)
  })

  it('says since when, or from when', () => {
    expect(plain(rateSince('2026-08-01', '2027-01-02'))).toBe(
      'Depuis le 1er août 2026',
    )
    expect(plain(rateSince('2027-02-01', '2027-01-02'))).toBe(
      'Dès le 1er févr.',
    )
  })
})

describe('interestBar', () => {
  const words = (earnedCents: number, totalCents: number) => {
    const { said, rest } = interestBar({ earnedCents, totalCents })
    return [plain(said), plain(rest)]
  }

  it('always adds up to the whole euros of the figure', () => {
    expect(words(6_545, 14_280)).toEqual(['65 € gagnés', '78 € à venir'])
    expect(words(6_550, 14_300)).toEqual(['66 € gagnés', '77 € à venir'])
  })

  it('says when nothing is earned yet, and when all is', () => {
    expect(words(0, 14_280)).toEqual(['Rien encore', '143 € à venir'])
    expect(words(14_280, 14_280)).toEqual(['143 € gagnés', ''])
    expect(interestBar({ earnedCents: 0, totalCents: 0 }).share).toBe(0)
  })
})
