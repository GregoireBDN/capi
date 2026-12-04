import { describe, expect, it } from 'vitest'
import { base64UrlToBytes, deviceName, readPushState } from './push'

describe('deviceName (#721)', () => {
  it('names the device the way the user knows it', () => {
    expect(
      deviceName(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15',
      ),
    ).toBe('iPhone')
    expect(
      deviceName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        'MacIntel',
        5,
      ),
    ).toBe('iPad')
    expect(
      deviceName(
        'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0 Mobile',
      ),
    ).toBe('Android')
    expect(
      deviceName(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0',
      ),
    ).toBe('Mac')
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(
      'PC Windows',
    )
    expect(deviceName('')).toBe('Appareil')
  })
})

describe('base64UrlToBytes', () => {
  it('reads a base64url key without padding', () => {
    expect([...base64UrlToBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239])
  })
})

describe('readPushState', () => {
  it('is unsupported where there is no Web Push (jsdom, pnpm dev)', async () => {
    expect(await readPushState()).toEqual({
      state: 'unsupported',
      endpoint: null,
    })
  })
})
