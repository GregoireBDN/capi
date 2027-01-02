import { describe, expect, it } from 'vitest'
import { knownCategory } from './known-merchants'

const out = (label: string) => knownCategory(label, -1_000)

describe('knownCategory', () => {
  it.each([
    ['PAIEMENT CB 1501 LILLE CARREFOUR MARKET CARTE 1234', 'groceries'],
    ['CB SUPERMARCHÉ DU CENTRE 03/09', 'groceries'],
    ['CB CAFE DE LA GARE 04/09', 'restaurants_cafes'],
    ['PRLV SEPA EDF CLIENTS PARTICULIERS', 'energy'],
    ['PRLV SEPA FREE MOBILE', 'telecom'],
    ['PAYPAL *SPOTIFY', 'leisure'],
    ['CB AMAZON.FR*AB12', 'shopping'],
    ['RETRAIT DAB 0210 LYON', 'cash_withdrawal'],
    ['PRLV SEPA DGFIP IMPOT', 'taxes'],
  ])('knows « %s »', (label, slug) => {
    expect(out(label)).toBe(slug)
  })

  it('takes the longest name found', () => {
    expect(out('CB UBER *TRIP')).toBe('transport')
    expect(out('CB UBER *EATS')).toBe('restaurants_cafes')
    expect(out('CB AMAZON PRIME')).toBe('leisure')
    expect(out('CB CARREFOUR STATION LENS')).toBe('transport')
    expect(out('CB PHARMACIE DU CARREFOUR')).toBe('health')
  })

  it('matches whole words only', () => {
    expect(out('CB REDFOX')).toBeNull()
    expect(out('CB CAFETERIALAND')).toBeNull()
  })

  it('leaves out what it does not know, or only looks like a name', () => {
    expect(out('CB MAISON LENOIR')).toBeNull()
    expect(out('PRLV SEPA ASSURANCE VIE EXEMPLE')).toBeNull()
    expect(out('CB HOTEL DE VILLE')).toBeNull()
    expect(out('CB ORANGE CENTRE')).toBeNull()
  })

  it('reads in a transfer only the words that say what it pays', () => {
    expect(out('VIR SEPA LOYER OCTOBRE')).toBe('rent')
    expect(out('VIREMENT MME LECLERC')).toBeNull()
    expect(out('VIR INST PICARD JEANNE')).toBeNull()
  })

  it('files a move to or from a savings account as a transfer', () => {
    expect(out('VIR SEPA VERS LIVRET EPARGNE')).toBe('savings_transfer')
    expect(knownCategory('VIR DEPUIS LIVRET A', 5_000)).toBe('savings_transfer')
    expect(knownCategory('INTERETS LIVRET A', 5_000)).toBeNull()
  })

  it('never takes a shop’s name for money in', () => {
    expect(knownCategory('VIR SALAIRE CARREFOUR', 200_000)).toBe('salary')
    expect(knownCategory('VIR SEPA CAF DU NORD', 20_000)).toBe('benefits')
    expect(knownCategory('CB CARREFOUR REMBOURSEMENT', 1_000)).toBeNull()
  })
})
