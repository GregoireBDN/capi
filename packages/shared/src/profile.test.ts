import { expect, it } from 'vitest'
import { isDeleteWord, memberSince } from './profile'

it('takes the word whatever the case and the spaces', () => {
  expect(isDeleteWord(' supprimer ')).toBe(true)
  expect(isDeleteWord('SUPPRIME')).toBe(false)
})

it('writes the sign-up day in Paris', () => {
  expect(memberSince('2026-12-02T23:30:00Z')).toBe('3 décembre 2026')
})
