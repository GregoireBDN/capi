import type { GivenAnswer } from '@capi/shared/given-files'
import { expect, it } from 'vitest'
import { spokenFiles } from './spoken'

const row = (name: string, answer: GivenAnswer) => ({
  given: { file: { name }, document: null, places: [], failed: false },
  answer,
})
const statement = row('octobre.pdf', {
  kind: 'known',
  place: 'statement',
  title: 'Relevé CIC',
  big: '24 opérations',
  under: 'Octobre · Compte test',
  aside: 'Octobre',
})

it('files are heard once each is looked at, by what they are', () => {
  const reading = row('paie.pdf', { kind: 'reading' })
  expect(spokenFiles([statement, reading])).toBeNull()
  const locked = row('secret.pdf', {
    kind: 'refused',
    reason: 'Protégé par un mot de passe',
  })
  const failed = row('paie.pdf', { kind: 'failed' })
  expect(spokenFiles([statement, locked, failed])).toBe(
    'Relevé CIC, 24 opérations, Octobre · Compte test, secret, Protégé par un mot de passe, paie, pas de réponse',
  )
})
