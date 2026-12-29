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
    ['Crédit Agricole', 'credit-agricole'],
    ['Crédit Agricole Nord de France', 'credit-agricole'],
    ['Caisse d’Épargne', 'caisse-epargne'],
    ["Caisse d'Epargne", 'caisse-epargne'],
    ['Banque Populaire', 'banque-populaire'],
    ['N26', 'n26'],
    ['Wise', 'wise'],
    ['Revolut', 'revolut'],
    ['Trade Republic', 'trade-republic'],
    ['Hello bank!', 'hello-bank'],
  ])('%s has its logo', (name, logo) => {
    expect(bankLogo(name)).toBe(logo)
  })

  // The last five have no file whose licence allows it (SOURCES.md).
  it.each([
    'Cicero Bank',
    'Wiseman Bank',
    'Hello',
    '',
    'Fortuneo',
    'Monabanq',
    'BforBank',
    'Nickel',
    'Sumeria',
  ])('%s has none', (name) => {
    expect(bankLogo(name)).toBeNull()
  })
})
