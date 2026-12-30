import { expect, it, vi } from 'vitest'
import { redirectSystemPath } from '#/app/+native-intent'
import {
  keepVerifyLink,
  keptVerifyLink,
  onVerifyLink,
  verifyLinkToken,
} from './verify-link'

it.each([
  ['https://capi.test/verify-email?token=ab12', 'ab12'],
  ['https://capi.test/verify-email/?a=1&token=ab12', 'ab12'],
  ['https://capi.test/verify-email', null],
  ['https://capi.test/verify-email?autre=ab12', null],
  ['https://capi.test/reset-password?token=ab12', null],
  ['capi://verification?token=ab12', null],
])('the token of %s', (address, token) =>
  expect(verifyLinkToken(address)).toBe(token),
)

it('keeps the link for the waiting screen, and tells it', () => {
  const told = vi.fn()
  const stop = onVerifyLink(told)
  for (const initial of [true, false]) {
    keepVerifyLink(null)
    expect(
      redirectSystemPath({
        path: 'https://capi.test/verify-email?token=ab12',
        initial,
      }),
    ).toBe('/verification')
    expect(keptVerifyLink()).toBe('ab12')
  }
  expect(told).toHaveBeenCalledTimes(4)
  stop()
  keepVerifyLink(null)
  expect(told).toHaveBeenCalledTimes(4)
})
