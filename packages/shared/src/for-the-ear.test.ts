import { describe, expect, it } from 'vitest'
import { HIDDEN_AMOUNT } from './discreet'
import { forTheEar } from './for-the-ear'
import { costPerKmText, kmText } from './fuel'
import { formatCents, formatWholeEuros } from './money'
import { formatShortDay } from './period'

describe('forTheEar', () => {
  it.each([
    [12_000, 'cent vingt euros'],
    [1_250, 'douze euros cinquante'],
    [305, 'trois euros et cinq centimes'],
    [99, 'quatre-vingt-dix-neuf centimes'],
    [1, 'un centime'],
    [100, 'un euro'],
    [0, 'zéro euro'],
    [123_456, 'mille deux cent trente-quatre euros cinquante-six'],
    [-4_210, 'moins quarante-deux euros dix'],
    [200_000_000, "deux millions d'euros"],
  ])('says %d cents « %s »', (cents, words) => {
    expect(forTheEar(formatCents(cents))).toBe(words)
  })

  it('says the amounts of a sentence, whole ones too', () => {
    expect(
      forTheEar(`${formatWholeEuros(18_500)} sur ${formatWholeEuros(300_000)}`),
    ).toBe('cent quatre-vingt-cinq euros sur trois mille euros')
    expect(forTheEar('+12,50 €')).toBe('plus douze euros cinquante')
    expect(forTheEar('−12,50 €')).toBe('moins douze euros cinquante')
  })

  it('says days and months whole', () => {
    expect(forTheEar(formatShortDay('2026-12-01'))).toBe('premier décembre')
    expect(forTheEar(formatShortDay('2026-07-14'))).toBe('14 juillet')
    expect(forTheEar(formatShortDay('2025-02-28', '2026'))).toBe(
      '28 février 2025',
    )
    expect(forTheEar('dépensés du 1er au 19 décembre')).toBe(
      'dépensés du premier au 19 décembre',
    )
  })

  it('spells no sign nor unit', () => {
    expect(forTheEar(kmText(84_210))).toBe('84210 kilomètres')
    expect(forTheEar(costPerKmText(95)!)).toBe('9,5 centimes du kilomètre')
    expect(forTheEar('12 %')).toBe('12 pour cent')
    expect(forTheEar('Rien pour « Zara ».')).toBe('Rien pour Zara.')
  })

  it('never says a hidden amount', () => {
    expect(forTheEar(`${HIDDEN_AMOUNT} de côté`)).toBe('montant masqué de côté')
  })
})
