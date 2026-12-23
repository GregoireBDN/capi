import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bankLogoUrl } from './bank-logos'

describe('bankLogoUrl', () => {
  it.each([
    ['CIC', '/banks/cic.png'],
    ['CIC Est', '/banks/cic.png'],
    ['Crédit Mutuel', '/banks/credit-mutuel.png'],
    ['BoursoBank', '/banks/bourso.png'],
    ['BNP Paribas', '/banks/bnp.png'],
    ['La Banque Postale', '/banks/la-banque-postale.png'],
    ['LCL', '/banks/lcl.png'],
    ['Société Générale', '/banks/societe-generale.png'],
  ])('%s has its logo, which is served', (name, url) => {
    expect(bankLogoUrl(name)).toBe(url)
    expect(existsSync(join(process.cwd(), 'public', url))).toBe(true)
  })

  it.each(['Cicero Bank', 'Crédit Agricole', ''])('%s has none', (name) => {
    expect(bankLogoUrl(name)).toBeNull()
  })
})
