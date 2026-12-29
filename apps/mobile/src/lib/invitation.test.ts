import { expect, it } from 'vitest'
import { redirectSystemPath } from '#/app/+native-intent'
import { invitationCode, invitationPage } from './invitation'

it.each([
  ['https://capi.test/inscription#code=ab-C_1', 'ab-C_1'],
  ['  Voici : https://capi.test/inscription#code=ab1  ', 'ab1'],
  ['ab-C_1', 'ab-C_1'],
  ['https://capi.test/inscription', null],
  ['', null],
])('%s', (pasted, code) => expect(invitationCode(pasted)).toBe(code))

it.each([
  ['https://capi.test/inscription#code=ab-C_1', '/inscription?code=ab-C_1'],
  ['https://capi.test/inscription/#code=ab1', '/inscription?code=ab1'],
  ['https://capi.test/inscription', null],
  ['https://capi.test/inscription#autre=1', null],
  ['https://capi.test/reset-password#code=ab1', null],
  ['capi://connexion?etape=ab1', null],
])('the page of %s', (address, page) =>
  expect(invitationPage(address)).toBe(page),
)

it('is where the iPhone opens Capi, from closed as from open', () => {
  for (const initial of [true, false]) {
    const open = (path: string) => redirectSystemPath({ path, initial })
    expect(open('https://capi.test/inscription#code=ab1')).toBe(
      '/inscription?code=ab1',
    )
    expect(open('capi://google?etape=ab1')).toBe('capi://google?etape=ab1')
  }
})
