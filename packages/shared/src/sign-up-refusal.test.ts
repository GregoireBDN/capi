import { expect, it } from 'vitest'
import { askForLink, signUpTrouble } from './sign-up-refusal'

it.each([
  [0, { ownEmail: false, offline: true }, 'offline'],
  [0, { ownEmail: false, offline: false }, 'server'],
  [502, { ownEmail: true, offline: false }, 'server'],
  [400, { ownEmail: false, offline: false }, 'link'],
  [400, { ownEmail: true, offline: false }, 'email'],
  [429, { ownEmail: true, offline: false }, null],
] as const)('status %s with %o: %s', (status, on, trouble) => {
  expect(signUpTrouble(status, on)).toBe(trouble)
})

it('names who to ask for a new link when known', () => {
  expect(askForLink('Dominique')).toBe('Ou demande un lien à Dominique')
  expect(askForLink(null)).toBe('Ou demande un nouveau lien')
})
