import { describe, expect, it } from 'vitest'
import { inlinedFont, keepFontsAsFiles } from './no-inline-fonts'

describe('fonts stay files of the site (#1755)', () => {
  it('never inlines a font, whatever its size', () => {
    expect(keepFontsAsFiles('/ui/src/fonts/capi-hidden-amount.woff2')).toBe(
      false,
    )
    expect(keepFontsAsFiles('/fonts/a.woff?v=2')).toBe(false)
    expect(keepFontsAsFiles('/fonts/a.TTF')).toBe(false)
  })

  it("leaves other small files to Vite's own limit", () => {
    expect(keepFontsAsFiles('/icons/dot.svg')).toBeUndefined()
    expect(keepFontsAsFiles('/img/pixel.png')).toBeUndefined()
  })

  it('finds a font written as a data: address', () => {
    expect(
      inlinedFont(
        '@font-face{src:url(data:font/woff2;base64,d09GMgAB) format("woff2")}',
      ),
    ).toContain('data:font/woff2')
    expect(
      inlinedFont("@font-face{src:url('data:application/font-woff;base64,AA')}"),
    ).not.toBeNull()
  })

  it('accepts fonts served as files and data: pictures', () => {
    expect(
      inlinedFont(
        '@font-face{src:url(/assets/capi-hidden-amount-abc.woff2) format("woff2")}',
      ),
    ).toBeNull()
    expect(
      inlinedFont('.a{background:url(data:image/svg+xml;base64,AA)}'),
    ).toBeNull()
  })
})
