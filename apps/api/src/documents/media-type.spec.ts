import { describe, expect, it } from 'vitest'
import { sniffMediaType } from './media-type'

const pad = (head: number[] | string) =>
  Buffer.concat([
    typeof head === 'string' ? Buffer.from(head, 'latin1') : Buffer.from(head),
    Buffer.alloc(32),
  ])

describe('sniffMediaType (#889)', () => {
  it('reads the type from the first bytes', () => {
    expect(sniffMediaType(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg')
    expect(
      sniffMediaType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe('image/png')
    expect(sniffMediaType(pad('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp')
    expect(sniffMediaType(pad('\0\0\0\x18ftypheic'))).toBe('image/heic')
    expect(sniffMediaType(pad('%PDF-1.7\n'))).toBe('application/pdf')
  })

  it('refuses anything else, whatever its name', () => {
    expect(sniffMediaType(pad('GIF89a'))).toBeNull()
    expect(sniffMediaType(pad('<svg xmlns='))).toBeNull()
    expect(sniffMediaType(pad('\0\0\0\x18ftypisom'))).toBeNull()
    expect(sniffMediaType(Buffer.from([0xff, 0xd8]))).toBeNull()
  })
})
