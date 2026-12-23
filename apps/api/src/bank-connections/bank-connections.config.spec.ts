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

  describe('the demo bank (#1314)', () => {
    const on = (database: string, named: string | undefined) =>
      bankProvidersFrom({
        DATABASE_URL: `postgres://capi:secret@db:5432/${database}`,
        DEMO_STAGING_DATABASE: named,
      }).map(({ connector }) => connector.provider)

    it('is there on the staging database only', () => {
      expect(on('finances_staging', 'finances_staging')).toEqual(['demo'])
    })

    it.each([
      ['production', 'finances', undefined],
      ['production, even named', 'finances', 'finances'],
      ['a database that is not the one named', 'finances', 'finances_staging'],
      ['a local database', 'finances_demo', undefined],
    ])('never on %s', (_name, database, named) => {
      expect(on(database, named)).toEqual([])
    })
  })
})
