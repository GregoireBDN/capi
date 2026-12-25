import { describe, expect, it } from 'vitest'
import { eurosInWords } from './amount-in-words'

describe('eurosInWords', () => {
  it.each([
    [0, 'zéro euros'],
    [1, 'un euro'],
    [21, 'vingt et un euros'],
    [71, 'soixante et onze euros'],
    [80, 'quatre-vingts euros'],
    [81, 'quatre-vingt-un euros'],
    [91, 'quatre-vingt-onze euros'],
    [200, 'deux cents euros'],
    [201, 'deux cent un euros'],
    [1000, 'mille euros'],
    [2985, 'deux mille neuf cent quatre-vingt-cinq euros'],
    [80_000, 'quatre-vingt mille euros'],
    [200_000, 'deux cent mille euros'],
    [1_000_000, "un million d'euros"],
    [2_000_001, 'deux millions un euros'],
    [-45, 'moins quarante-cinq euros'],
  ])('%i → %s', (n, words) => {
    expect(eurosInWords(n)).toBe(words)
  })
})
