import { describe, expect, it } from 'vitest'
import { ApiError } from '#/lib/session-fetch'
import { authFailure, mustRestart } from './failure'

const refused = (status: number, message: string, retryAfter?: number) =>
  new ApiError(status, undefined, { message: [message] }, retryAfter ?? null)

describe('authFailure', () => {
  it.each([
    [refused(401, 'Invalid credentials'), 'Mauvais mot de passe'],
    [
      new ApiError(0),
      'Capi ne répond pas. Tailscale est allumé ? Sinon, réessaie dans un instant.',
    ],
    [
      new ApiError(503),
      'Capi ne répond pas. Tailscale est allumé ? Sinon, réessaie dans un instant.',
    ],
    [refused(429, 'Too many attempts'), 'Trop d’essais, attends un peu'],
    [refused(429, '', 15), 'Trop d’essais, réessaie dans 15 s'],
    [refused(429, '', 61), 'Trop d’essais, réessaie dans 2 min'],
    [refused(403, 'Account suspended'), 'Compte suspendu'],
    [
      refused(401, 'Admin account signs in on the tailnet only'),
      'Compte admin : connexion depuis son adresse privée',
    ],
    [new TypeError('bug'), 'Ça n’a pas marché, réessaie'],
  ])('says %s', (error, text) =>
    expect(authFailure(error, 'Mauvais mot de passe')).toBe(text),
  )
})

it('knows an expired step from a wrong code', () => {
  expect(mustRestart(refused(401, 'Sign in again'))).toBe(true)
  expect(mustRestart(refused(401, 'Wrong code'))).toBe(false)
})
