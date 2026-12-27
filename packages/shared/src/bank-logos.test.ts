import { describe, expect, it } from 'vitest'
import { bankLogo } from './bank-logos'

describe('bankLogo', () => {
  it.each([
    ['CIC', 'cic'],
    ['CIC Est', 'cic'],
    ['Crédit Mutuel', 'credit-mutuel'],
    ['BoursoBank', 'bourso'],
    ['BNP Paribas', 'bnp'],
    ['La Banque Postale', 'la-banque-postale'],
    ['LCL', 'lcl'],
    ['Société Générale', 'societe-generale'],
  ])('%s has its logo', (name, logo) => {
    expect(bankLogo(name)).toBe(logo)
  })

  it.each(['Cicero Bank', 'Crédit Agricole', ''])('%s has none', (name) => {
    expect(bankLogo(name)).toBeNull()
  })
})
