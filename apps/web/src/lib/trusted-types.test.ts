import { deckCards } from '@capi/shared/welcome-deck'
import { welcomePicture } from '@capi/shared/welcome-pictures'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { INLINE_SCRIPTS, THEME_INIT_SCRIPT } from './inline-scripts'
import {
  POLICY_NAME,
  allowHTML,
  allowScriptURL,
  isPlainDrawing,
  resetTrustedTypesPolicyForTests,
  trustedDrawing,
  trustedInlineScript,
  trustedScriptURL,
} from './trusted-types'

const ORIGIN = 'https://capi.example'

afterEach(() => {
  vi.unstubAllGlobals()
  resetTrustedTypesPolicyForTests()
})

describe('the capi policy rules', () => {
  it("lets through the app's inline scripts only, exactly", () => {
    for (const script of INLINE_SCRIPTS) expect(allowHTML(script)).toBe(script)
    expect(() => allowHTML('<img src=x onerror=alert(1)>')).toThrow(TypeError)
    expect(() => allowHTML(`${THEME_INIT_SCRIPT} `)).toThrow(TypeError)
  })

  it('lets through every picture of « On garde quoi ? »', () => {
    const faces = { text: 'var(--font-sans)', figure: 'Figure', weight: 600 }
    const cards = deckCards(undefined, () => false)
    expect(cards.length).toBeGreaterThan(0)
    for (const { id } of cards) {
      const svg = welcomePicture(id, faces)
      expect(trustedDrawing(svg)).toBe(svg)
    }
  })

  it('refuses a drawing with anything but shapes and words', () => {
    const svg = (inside: string, more = '') =>
      `<svg xmlns="http://www.w3.org/2000/svg"${more}>${inside}</svg>`
    expect(isPlainDrawing(svg('<g><text x="1">24 €</text></g>'))).toBe(true)
    for (const bad of [
      svg('<script>alert(1)</script>'),
      svg('', ' onload="alert(1)"'),
      svg('<rect onclick="alert(1)"/>'),
      svg('<rect style="fill:red"/>'),
      svg('<rect fill="url(https://evil.example/x)"/>'),
      svg('<a href="javascript:alert(1)"><text>x</text></a>'),
      svg('<foreignObject><img src=x onerror=alert(1)></foreignObject>'),
      svg('<image href="https://evil.example/x.png"/>'),
      svg('<text>&lt;img&gt;</text>'),
      svg('<rect x=1/>'),
      `${svg('')}<img src=x onerror=alert(1)>`,
      `<b>x</b>${svg('')}`,
    ]) {
      expect(isPlainDrawing(bad), bad).toBe(false)
      expect(() => allowHTML(bad)).toThrow(TypeError)
    }
  })

  it('lets through same-origin script URLs only', () => {
    expect(allowScriptURL('/sw.js', ORIGIN)).toBe('/sw.js')
    expect(allowScriptURL('/assets/worker-abc.js', ORIGIN)).toBe(
      '/assets/worker-abc.js',
    )
    expect(allowScriptURL(`${ORIGIN}/sw.js`, ORIGIN)).toBe(`${ORIGIN}/sw.js`)
    expect(() => allowScriptURL('https://evil.example/x.js', ORIGIN)).toThrow(
      TypeError,
    )
    expect(() => allowScriptURL('//evil.example/x.js', ORIGIN)).toThrow(
      TypeError,
    )
    expect(() => allowScriptURL('data:text/javascript,1', ORIGIN)).toThrow(
      TypeError,
    )
  })
})

describe('with Trusted Types in the browser', () => {
  it('creates the capi policy once and passes values through it', () => {
    const createPolicy = vi.fn(
      (
        _name: string,
        rules: {
          createHTML: (input: string) => string
          createScriptURL: (input: string) => string
        },
      ) => ({
        createHTML: (input: string) => ({ html: rules.createHTML(input) }),
        createScriptURL: (input: string) => rules.createScriptURL(input),
      }),
    )
    vi.stubGlobal('trustedTypes', { createPolicy })

    expect(trustedInlineScript(THEME_INIT_SCRIPT)).toEqual({
      html: THEME_INIT_SCRIPT,
    })
    expect(trustedScriptURL('/sw.js')).toBe('/sw.js')
    expect(() => trustedScriptURL('https://evil.example/sw.js')).toThrow(
      TypeError,
    )
    expect(createPolicy).toHaveBeenCalledTimes(1)
    expect(createPolicy.mock.calls[0]?.[0]).toBe(POLICY_NAME)
  })
})

describe('without Trusted Types', () => {
  it('returns the checked strings unchanged', () => {
    vi.stubGlobal('trustedTypes', undefined)

    expect(trustedInlineScript(THEME_INIT_SCRIPT)).toBe(THEME_INIT_SCRIPT)
    expect(() => trustedInlineScript('<b>x</b>')).toThrow(TypeError)
    expect(trustedScriptURL('/sw.js')).toBe('/sw.js')
  })
})
