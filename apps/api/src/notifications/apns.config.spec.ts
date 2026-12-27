import { describe, expect, it } from 'vitest'
import { apnsKeyFrom } from './apns.config'

/** Apple's push key in the environment (#1501). Not a real key. */
describe('apnsKeyFrom', () => {
  const pem =
    '-----BEGIN PRIVATE KEY-----\nQUJDREVGR0g=\n-----END PRIVATE KEY-----'
  const all = {
    APNS_KEY_ID: 'ABCDE12345',
    APNS_TEAM_ID: 'TEAM123456',
    APNS_PRIVATE_KEY: pem.replaceAll('\n', '\\n'),
    APNS_TOPIC: 'app.capi.fictive',
  }

  it('is off without the key: none of the four, or empty ones', () => {
    expect(apnsKeyFrom({})).toBeNull()
    expect(
      apnsKeyFrom({ APNS_KEY_ID: '', APNS_PRIVATE_KEY: '', APNS_TOPIC: '' }),
    ).toBeNull()
  })

  it('reads the four values, the key on one line or as the file has it', () => {
    const key = {
      keyId: 'ABCDE12345',
      teamId: 'TEAM123456',
      privateKey: pem,
      topic: 'app.capi.fictive',
    }
    expect(apnsKeyFrom(all)).toEqual(key)
    expect(apnsKeyFrom({ ...all, APNS_PRIVATE_KEY: `${pem}\n` })).toEqual({
      ...key,
      privateKey: `${pem}\n`,
    })
  })

  it('refuses a part of the key, so the API does not start half set up', () => {
    expect(() => apnsKeyFrom({ ...all, APNS_TOPIC: undefined })).toThrow(
      /set all four or none/,
    )
    expect(() => apnsKeyFrom({ APNS_TOPIC: 'app.capi.fictive' })).toThrow(
      /set all four or none/,
    )
  })

  it('refuses a value of the wrong shape, without repeating it', () => {
    const attempt = () =>
      apnsKeyFrom({ ...all, APNS_PRIVATE_KEY: 'pas une clé secrète' })
    expect(attempt).toThrow(/APNS_PRIVATE_KEY/)
    expect(attempt).not.toThrow(/secrète/)
    expect(() => apnsKeyFrom({ ...all, APNS_KEY_ID: 'court' })).toThrow(
      /APNS_KEY_ID/,
    )
  })
})
