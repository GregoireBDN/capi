import { describe, expect, it } from 'vitest'
import { detectBrowser } from './browser'

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  firefox:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 15.1; rv:133.0) Gecko/20100101 Firefox/133.0',
}

describe('detectBrowser (#539)', () => {
  it('sees every iPhone browser, and an iPad asking for desktop pages, as iOS', () => {
    expect(detectBrowser(UA.iphone)).toEqual({ browser: 'ios', mobile: true })
    expect(detectBrowser(UA.iphoneChrome)).toEqual({
      browser: 'ios',
      mobile: true,
    })
    expect(detectBrowser(UA.ipad, 'MacIntel', 5)).toEqual({
      browser: 'ios',
      mobile: true,
    })
  })

  it('tells Safari for Mac from Chromium on a Mac', () => {
    expect(detectBrowser(UA.macSafari, 'MacIntel', 0)).toEqual({
      browser: 'mac-safari',
      mobile: false,
    })
    expect(detectBrowser(UA.macChrome, 'MacIntel', 0)).toEqual({
      browser: 'chromium',
      mobile: false,
    })
  })

  it('sees Edge and Android Chrome as Chromium, Firefox as other', () => {
    expect(detectBrowser(UA.edge)).toEqual({
      browser: 'chromium',
      mobile: false,
    })
    expect(detectBrowser(UA.android)).toEqual({
      browser: 'chromium',
      mobile: true,
    })
    expect(detectBrowser(UA.firefox).browser).toBe('other')
  })
})
