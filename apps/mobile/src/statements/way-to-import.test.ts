import { expect, it } from 'vitest'
import { redirectSystemPath } from '../app/+native-intent'
import { wayToImport } from './way-to-import'

it('reaches Relevés from any page (#1640)', () => {
  expect(wayToImport('/import')).toBe('there')
  expect(wayToImport('/import/0f3a')).toBe('back')
  expect(wayToImport('/import/account/0f3a')).toBe('back')
  expect(wayToImport('/')).toBe('open')
  expect(wayToImport('/transactions')).toBe('open')
})

it('closes the half panel first, the months’ too', () => {
  expect(wayToImport('/ajouter')).toBe('close')
  expect(wayToImport('/mois')).toBe('close')
})

it('a shared file is not an address, every link still is', () => {
  const file = 'file:///var/mobile/Documents/Inbox/releve.pdf'
  expect(redirectSystemPath({ path: file, initial: true })).toBe('/')
  expect(redirectSystemPath({ path: file, initial: false })).toBeNull()
  for (const path of ['capi://import/bank?state=app.a', '/owed/12'])
    expect(redirectSystemPath({ path, initial: false })).toBe(path)
})
