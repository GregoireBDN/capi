/**
 * The stars of a hidden amount (« Étoiles », `HIDDEN_AMOUNT`): one glyph,
 * U+E000, held in the code and handed to the browser as bytes. Nothing is
 * asked of the network, so no stars are ever late: as a file of its own, the
 * face was only fetched once an amount was on screen, and a slow network drew
 * empty boxes until it arrived (#1867). Bytes are not a fetch: `font-src`
 * does not apply to them.
 */
import { HIDDEN_AMOUNT_WOFF2 } from './hidden-amount-face.data'

/** Those of the regular faces (`globals.css`), or the browser never joins the
 * stars to « Instrument Sans ». */
const DESCRIPTORS: FontFaceDescriptors = {
  style: 'normal',
  weight: '400 700',
  stretch: '100%',
  display: 'block',
  unicodeRange: 'U+E000-E00F',
}

/** Adds the face to the page; nothing on the server, nor where the browser
 * has no such API (tests). */
export function addHiddenAmountFace(): void {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return
  const bytes = Uint8Array.from(atob(HIDDEN_AMOUNT_WOFF2), (c) =>
    c.charCodeAt(0),
  )
  const face = new FontFace('Instrument Sans', bytes, DESCRIPTORS)
  document.fonts.add(face)
}
