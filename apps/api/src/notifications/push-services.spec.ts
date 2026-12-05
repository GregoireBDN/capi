import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { describe, expect, it } from 'vitest'
import { SubscribePushDto, TestPushDto } from './notifications.dto'
import { isPushServiceEndpoint } from './push-services'

/** Endpoints as each browser gives them (synthetic tokens). */
const REAL = [
  // Chrome, Android Chrome
  'https://fcm.googleapis.com/fcm/send/dGVzdA:APA91bExemple',
  'https://fcm.googleapis.com/wp/dGVzdA:APA91bExemple',
  // Safari, iPhone
  'https://web.push.apple.com/QExempleToken',
  // Firefox
  'https://updates.push.services.mozilla.com/wpush/v2/gAAAAExemple',
  // Edge
  'https://wns2-par02p.notify.windows.com/w/?token=BQYAAAExemple',
]

const REFUSED = [
  // internal or unknown hosts
  'https://db.internal/x',
  'https://localhost/x',
  'https://capi.gbodin.cloud/api/health',
  'https://push.exemple.test/x',
  // look-alikes
  'https://fcm.googleapis.com.exemple.test/x',
  'https://evil-fcm.googleapis.com/x',
  'https://exemplepush.apple.com/x',
  'https://push.apple.com.exemple.test/x',
  'https://notify.windows.com.exemple.test/x',
  'https://updates.push.services.mozilla.com.exemple.test/x',
  // IP literals
  'https://127.0.0.1/x',
  'https://10.0.0.5/x',
  'https://[::1]/x',
  'https://2130706433/x',
  // userinfo, another port, another scheme
  'https://user:pass@fcm.googleapis.com/fcm/send/x',
  'https://fcm.googleapis.com@db.internal/x',
  'https://fcm.googleapis.com:8443/fcm/send/x',
  'http://fcm.googleapis.com/fcm/send/x',
  'not a url',
]

describe('isPushServiceEndpoint (#764)', () => {
  it.each(REAL)('accepts %s', (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(true)
  })

  it.each(REFUSED)('refuses %s', (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(false)
  })

  it('accepts the explicit default port', () => {
    expect(
      isPushServiceEndpoint('https://fcm.googleapis.com:443/fcm/send/x'),
    ).toBe(true)
  })
})

describe('push endpoint DTOs (400 on an unknown push service)', () => {
  const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }

  async function errors(
    cls: typeof SubscribePushDto | typeof TestPushDto,
    endpoint: string,
  ) {
    const dto = plainToInstance(cls, { endpoint, keys, deviceName: 'iPhone' })
    const found = await validate(dto as object, { whitelist: true })
    return found.filter((error) => error.property === 'endpoint')
  }

  it.each(REAL)('subscribe and test accept %s', async (endpoint) => {
    expect(await errors(SubscribePushDto, endpoint)).toEqual([])
    expect(await errors(TestPushDto, endpoint)).toEqual([])
  })

  it.each(REFUSED)('subscribe and test refuse %s', async (endpoint) => {
    expect(await errors(SubscribePushDto, endpoint)).toHaveLength(1)
    expect(await errors(TestPushDto, endpoint)).toHaveLength(1)
  })
})
