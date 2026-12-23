import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { base64Url, googleAnswer } from './google-answer'

it.each([
  ['capi://connexion?etape=a.b-c_d', { step: 'a.b-c_d', verifier: 'v' }],
  ['capi://connexion?google=inconnu', 'unknown'],
  ['capi://connexion?google=erreur', 'failed'],
  ['capi://connexion', 'failed'],
])('%s', (address, answer) =>
  expect(googleAnswer(address, 'v')).toEqual(answer),
)

it('writes bytes as the API reads them', () => {
  const hash = createHash('sha256').update('capi').digest()
  expect(base64Url(hash)).toBe(hash.toString('base64url'))
  expect(base64Url(new Uint8Array([251, 255, 254]))).toBe('-__-')
})
