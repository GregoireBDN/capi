import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CRYPTO_PLACE_LOGOS } from '@capi/shared/crypto-places'
import { expect, it } from 'vitest'

/** Read as text: a picture cannot be imported outside the app's bundler. */
const LOGOS = readFileSync(join(import.meta.dirname, 'place-logos.ts'), 'utf8')

it.each(CRYPTO_PLACE_LOGOS)('%s has its logo, carried by the app', (logo) => {
  const file = `assets/crypto-places/${logo}.png`
  expect(existsSync(join(import.meta.dirname, '../..', file))).toBe(true)
  expect(LOGOS).toContain(`'../../${file}'`)
})
