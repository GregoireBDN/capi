import { describe, expect, it } from 'vitest'
import { securityPriceSourceFrom } from './prices.config'

describe('securityPriceSourceFrom', () => {
  it('is off without a key', () => {
    expect(securityPriceSourceFrom({})).toBeNull()
    expect(
      securityPriceSourceFrom({
        SECURITY_PRICE_API_KEY: '',
        SECURITY_PRICE_USER_EMAIL: '',
      }),
    ).toBeNull()
  })

  it('serves one account', () => {
    expect(
      securityPriceSourceFrom({
        SECURITY_PRICE_API_KEY: 'spec-key',
        SECURITY_PRICE_USER_EMAIL: 'owner@capi.test',
      })?.onlyFor,
    ).toBe('owner@capi.test')
  })

  it('refuses a key without its account, and never prints it', () => {
    const boot = () =>
      securityPriceSourceFrom({ SECURITY_PRICE_API_KEY: 'spec-key' })
    expect(boot).toThrow('set both or none')
    expect(boot).not.toThrow('spec-key')
  })
})
