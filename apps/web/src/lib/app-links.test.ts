import { describe, expect, it } from 'vitest'
import { APP_LINKS, APP_LINKS_PATH } from './app-links'
import { cacheHeadersFor } from './cache-policy'

describe('the links the iPhone app opens (#1666)', () => {
  it('hands over the invitation and the link that verifies, never a password’s', () => {
    const [app, ...others] = APP_LINKS.applinks.details
    expect(others).toEqual([])
    expect(app.components).toEqual([
      { '/': '/inscription', '#': 'code=*' },
      { '/': '/verify-email', '?': { token: '?*' } },
    ])
  })

  it('names production’s app', () => {
    expect(APP_LINKS.applinks.details[0].appIDs).toEqual([
      expect.stringMatching(/^[A-Z0-9]{10}\.cloud\.gbodin\.capi$/),
    ])
  })

  it('may be kept an hour by Apple, unlike the pages', () => {
    expect(cacheHeadersFor(APP_LINKS_PATH)).toEqual({
      'cache-control': 'public, max-age=3600',
    })
  })
})
