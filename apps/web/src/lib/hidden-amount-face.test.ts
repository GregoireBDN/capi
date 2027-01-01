// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('the face of the stars (#1867)', () => {
  it('is added from its bytes as soon as the mode is loaded', async () => {
    const made: [string, Uint8Array, FontFaceDescriptors][] = []
    vi.stubGlobal(
      'FontFace',
      class {
        constructor(
          family: string,
          source: Uint8Array,
          descriptors: FontFaceDescriptors,
        ) {
          made.push([family, source, descriptors])
        }
      },
    )
    const add = vi.fn()
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add },
    })

    await import('@capi/ui/lib/discreet')

    expect(add).toHaveBeenCalledOnce()
    const [family, bytes, descriptors] = made[0]
    // Not an address: nothing to fetch, so nothing to wait for.
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('wOF2')
    expect(family).toBe('Instrument Sans')
    expect(descriptors.unicodeRange).toBe('U+E000-E00F')
  })
})
