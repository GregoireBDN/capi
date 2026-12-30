import { expect, it } from 'vitest'
import { redirectSystemPath } from '../app/+native-intent'
import { forgetHanded, handedFiles } from '#/filing/handed'
import { wayToArrival } from './way-to-arrival'

it('opens « Documents importés » over any page (#1640)', () => {
  expect(wayToArrival('/importes')).toBe('there')
  for (const path of ['/', '/transactions', '/import/0f3a', '/filing'])
    expect(wayToArrival(path)).toBe('open')
})

it('closes the half panel first, the months’ too', () => {
  expect(wayToArrival('/ajouter')).toBe('close')
  expect(wayToArrival('/mois')).toBe('close')
})

it('a shared file is not an address, every link still is', () => {
  const file = 'file:///var/mobile/tmp/capi-Inbox/releve.pdf'
  expect(redirectSystemPath({ path: file, initial: true })).toBe('/')
  expect(redirectSystemPath({ path: file, initial: false })).toBeNull()
  // Kept for the gathering, Capi closed or open (#1768).
  expect(handedFiles()).toEqual([file])
  forgetHanded()
  for (const path of ['capi://import/bank?state=app.a', '/owed/12'])
    expect(redirectSystemPath({ path, initial: false })).toBe(path)
})
