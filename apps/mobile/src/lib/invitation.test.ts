import { expect, it } from 'vitest'
import { invitationCode } from './invitation'

it.each([
  ['https://capi.test/inscription#code=ab-C_1', 'ab-C_1'],
  ['  Voici : https://capi.test/inscription#code=ab1  ', 'ab1'],
  ['ab-C_1', 'ab-C_1'],
  ['https://capi.test/inscription', null],
  ['', null],
])('%s', (pasted, code) => expect(invitationCode(pasted)).toBe(code))
