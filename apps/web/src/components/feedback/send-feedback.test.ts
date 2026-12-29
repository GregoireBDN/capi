import { describe, expect, it } from 'vitest'
import { deviceWords } from './send-feedback'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

describe('deviceWords', () => {
  it.each([
    [IPHONE, 390, 844, 'iPhone, Safari, 390x844'],
    [MAC_CHROME, 1280, 800, 'Mac, Chrome, 1280x800'],
    ['something else', 800, 600, '800x600'],
  ])('names the system, the browser and the window', (agent, w, h, words) => {
    expect(deviceWords(agent, w, h)).toBe(words)
  })
})
