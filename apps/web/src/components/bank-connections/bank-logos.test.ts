import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { bankLogo } from '@capi/shared/bank-logos'
import { describe, expect, it } from 'vitest'

describe('the banks’ logos', () => {
  it.each([
    'CIC',
    'Crédit Mutuel',
    'BoursoBank',
    'BNP Paribas',
    'La Banque Postale',
    'LCL',
    'Société Générale',
    'Crédit Agricole',
    'Caisse d’Épargne',
    'Banque Populaire',
    'N26',
    'Wise',
    'Revolut',
    'Trade Republic',
    'Hello bank!',
  ])('%s has its logo, which is served', (name) => {
    const file = join(process.cwd(), 'public', 'banks', `${bankLogo(name)}.png`)
    expect(existsSync(file)).toBe(true)
  })
})
