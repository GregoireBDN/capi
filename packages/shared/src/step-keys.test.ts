import { afterEach, describe, expect, it } from 'vitest'
import { applyDiscreet } from './discreet'
import { cutWords, stepEuros, stepWords } from './step-keys'

/** Intl's no-break spaces, as plain ones. */
const plain = (value: unknown) =>
  JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' ')) as unknown

describe('the keys on each side of a figure (#1691)', () => {
  afterEach(() => applyDiscreet(false))

  it('say what a tap does, on the key and to readers', () => {
    expect(plain(stepWords(stepEuros(1_000)))).toEqual({
      less: { text: '−10 €', label: 'Moins 10 €' },
      more: { text: '+10 €', label: 'Plus 10 €' },
    })
    expect(plain(stepWords('5 %', 'de marge').more)).toEqual({
      text: '+5 %',
      label: 'Plus 5 % de marge',
    })
  })

  it('say the last step of what is left, and go off at the end', () => {
    expect(
      plain(cutWords({ less: 1_000, more: 735 }, 1_000, 'Vacances')),
    ).toEqual({
      less: { text: '−10 €', label: 'Moins 10 € à Vacances', off: false },
      more: { text: '+7,35 €', label: 'Plus 7,35 € à Vacances', off: false },
    })
    expect(
      plain(cutWords({ less: 0, more: 1_000 }, 1_000, 'Vacances').less),
    ).toEqual({
      text: '−10 €',
      label: 'Moins 10 € à Vacances',
      off: true,
    })
  })

  it('stay readable with the amounts hidden: a step is no secret', () => {
    applyDiscreet(true)
    expect(plain(stepEuros(5_000))).toBe('50 €')
  })
})
