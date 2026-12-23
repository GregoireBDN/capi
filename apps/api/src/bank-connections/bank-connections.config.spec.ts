import { describe, expect, it } from 'vitest'
import { bankProvidersFrom } from './bank-connections.config'
import { TEST_APP } from './testing/enable-banking-fake'

const SET = {
  ENABLE_BANKING_APPLICATION_ID: TEST_APP.applicationId,
  ENABLE_BANKING_PRIVATE_KEY: Buffer.from(TEST_APP.privateKey).toString(
    'base64',
  ),
  ENABLE_BANKING_USER_EMAIL: 'owner@capi.test',
}

describe('bankProvidersFrom', () => {
  it('is off without a key, empty values included', () => {
    expect(bankProvidersFrom({})).toEqual([])
    expect(
      bankProvidersFrom({
        ENABLE_BANKING_APPLICATION_ID: '',
        ENABLE_BANKING_PRIVATE_KEY: '',
        ENABLE_BANKING_USER_EMAIL: '',
      }),
    ).toEqual([])
  })

  it('serves one user only', () => {
    const [provider] = bankProvidersFrom(SET)
    expect(provider.connector.provider).toBe('enable_banking')
    expect(provider.onlyFor).toBe('owner@capi.test')
  })

  it.each(Object.keys(SET))('refuses to start without %s', (name) => {
    expect(() => bankProvidersFrom({ ...SET, [name]: '' })).toThrow(
      /set all three or none/,
    )
  })

  it('refuses a key it cannot read, without quoting it', () => {
    const start = () =>
      bankProvidersFrom({ ...SET, ENABLE_BANKING_PRIVATE_KEY: 'c2VjcmV0' })
    expect(start).toThrow(/INVALID_KEY/)
    expect(start).not.toThrow(/secret|c2VjcmV0/)
  })
})
