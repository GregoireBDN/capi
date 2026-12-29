import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bankLogo } from '@capi/shared/bank-logos'
import { describe, expect, it } from 'vitest'

/** Read as text: a picture cannot be imported outside the app's bundler. */
const LOGOS = readFileSync(join(import.meta.dirname, 'bank-logos.ts'), 'utf8')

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
  ])('%s has its logo, carried by the app', (name) => {
    const file = `assets/banks/${bankLogo(name)}.png`
    expect(existsSync(join(import.meta.dirname, '../..', file))).toBe(true)
    expect(LOGOS).toContain(`'../../${file}'`)
  })
})
