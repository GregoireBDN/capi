import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { base64Url, googleAnswer, googleLinkFailure } from './google-answer'

it.each([
  ['capi://connexion?etape=a.b-c_d', { step: 'a.b-c_d', verifier: 'v' }],
  ['capi://connexion?google=inconnu', 'unknown'],
  ['capi://connexion?google=erreur', 'failed'],
  ['capi://connexion', 'failed'],
  // Back from a link (#1520): the same step, on the « Google » panel.
  ['capi://google?etape=abc', { step: 'abc', verifier: 'v' }],
  ['capi://google?google=erreur', 'failed'],
  // Back with Google's picture (#1580), on Réglages › Compte.
  ['capi://settings/account?etape=abc', { step: 'abc', verifier: 'v' }],
  ['capi://settings/account?google=erreur', 'failed'],
])('%s', (address, answer) =>
  expect(googleAnswer(address, 'v')).toEqual(answer),
)

it('writes bytes as the API reads them', () => {
  const hash = createHash('sha256').update('capi').digest()
  expect(base64Url(hash)).toBe(hash.toString('base64url'))
  expect(base64Url(new Uint8Array([251, 255, 254]))).toBe('-__-')
})

it('says why Google was not linked', () => {
  expect(googleLinkFailure(409)).toContain('déjà utilisé')
  expect(googleLinkFailure(400)).toContain('expiré')
  expect(googleLinkFailure(403)).toContain('ne se lie pas')
  expect(googleLinkFailure(null)).toBe(googleLinkFailure(500))
})
