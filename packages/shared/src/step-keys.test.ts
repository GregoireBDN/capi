import { afterEach, describe, expect, it } from 'vitest'
import { applyDiscreet } from './discreet'
import { cutWords, stepEuros, stepWords } from './step-keys'

/** Intl's no-break spaces, as plain ones. */
const plain = (value: unknown) =>
  JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' ')) as unknown

describe('the − and + keys against a figure (#1691)', () => {
  afterEach(() => applyDiscreet(false))

  it('say what a tap does to readers', () => {
    expect(plain(stepWords(stepEuros(1_000)))).toEqual({
      less: 'Moins 10 €',
      more: 'Plus 10 €',
    })
    expect(plain(stepWords('5 %', 'de marge').more)).toBe('Plus 5 % de marge')
  })

  it('say the last step of what is left, and go off at the end', () => {
    expect(
      plain(cutWords({ less: 1_000, more: 735 }, 1_000, 'Vacances')),
    ).toEqual({
      less: { label: 'Moins 10 € à Vacances', off: false },
      more: { label: 'Plus 7,35 € à Vacances', off: false },
    })
    expect(
      plain(cutWords({ less: 0, more: 1_000 }, 1_000, 'Vacances').less),
    ).toEqual({ label: 'Moins 10 € à Vacances', off: true })
  })

  it('stay readable with the amounts hidden: a step is no secret', () => {
    applyDiscreet(true)
    expect(plain(stepEuros(5_000))).toBe('50 €')
  })
})
