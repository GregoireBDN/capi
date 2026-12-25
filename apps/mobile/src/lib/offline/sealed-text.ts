/**
 * A text as bytes and back, without the engine's own decoder (the iPhone's
 * has none on some versions): every character past ASCII is written as its
 * JSON escape, so the text must be JSON, where an escape reads the same.
 */
export function jsonBytes(json: string): Uint8Array {
  const ascii = json.replace(
    /[\u0080-\uffff]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
  return Uint8Array.from(ascii, (char) => char.charCodeAt(0))
}

const CHUNK = 8192

export function jsonOfBytes(bytes: Uint8Array): string {
  let text = ''
  for (let at = 0; at < bytes.length; at += CHUNK)
    text += String.fromCharCode(...bytes.subarray(at, at + CHUNK))
  return text
}
