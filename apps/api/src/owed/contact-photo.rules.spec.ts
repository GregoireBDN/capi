import { describe, expect, it } from 'vitest'
import {
  checkContactPhoto,
  CONTACT_PHOTO_MAX_BYTES,
  contactPhotoDataUrl,
} from './contact-photo.rules'

/** A marker segment: FF, marker, 2-byte length, payload. */
function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.alloc(4)
  head[0] = 0xff
  head[1] = marker
  head.writeUInt16BE(payload.length + 2, 2)
  return Buffer.concat([head, payload])
}

function startOfFrame(width: number, height: number): Buffer {
  const payload = Buffer.alloc(9)
  payload[0] = 8
  payload.writeUInt16BE(height, 1)
  payload.writeUInt16BE(width, 3)
  payload[5] = 1
  return segment(0xc0, payload)
}

const SOI = Buffer.from([0xff, 0xd8])
const EOI = Buffer.from([0xff, 0xd9])
const JFIF = segment(0xe0, Buffer.from('JFIF\u0000\u0001\u0001', 'latin1'))
const EXIF = segment(
  0xe1,
  Buffer.from('Exif\u0000\u0000GPS 48.85 2.35', 'latin1'),
)
const COMMENT = segment(0xfe, Buffer.from('iPhone de Camille', 'latin1'))
const SCAN = Buffer.concat([
  segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])),
  Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]),
])

function jpeg(parts: Buffer[]): string {
  return Buffer.concat([SOI, ...parts, SCAN, EOI]).toString('base64')
}

describe('checkContactPhoto', () => {
  it('keeps a square JPEG and drops its metadata', () => {
    const result = checkContactPhoto(
      jpeg([JFIF, EXIF, COMMENT, startOfFrame(256, 256)]),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const kept = Buffer.from(result.base64, 'base64')
    expect(kept.includes(Buffer.from('Exif'))).toBe(false)
    expect(kept.includes(Buffer.from('GPS'))).toBe(false)
    expect(kept.includes(Buffer.from('Camille'))).toBe(false)
    expect(kept.includes(Buffer.from('JFIF'))).toBe(true)
    expect(kept).toEqual(
      Buffer.concat([SOI, JFIF, startOfFrame(256, 256), SCAN, EOI]),
    )
  })

  it('takes a JPEG data URL', () => {
    const base64 = jpeg([startOfFrame(128, 128)])
    expect(checkContactPhoto(contactPhotoDataUrl(base64))).toEqual({
      ok: true,
      base64,
    })
  })

  it('refuses what is not a JPEG', () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    expect(checkContactPhoto(png.toString('base64'))).toEqual({
      ok: false,
      problem: 'not-jpeg',
    })
    expect(checkContactPhoto('not base64 at all!')).toMatchObject({
      problem: 'not-jpeg',
    })
    expect(checkContactPhoto('')).toMatchObject({ problem: 'not-jpeg' })
    // No size before the scan, or cut short.
    expect(checkContactPhoto(jpeg([JFIF]))).toMatchObject({
      problem: 'not-jpeg',
    })
    const cut = Buffer.concat([SOI, startOfFrame(64, 64).subarray(0, 6), EOI])
    expect(checkContactPhoto(cut.toString('base64'))).toMatchObject({
      problem: 'not-jpeg',
    })
  })

  it('refuses a photo that is not square or out of bounds', () => {
    for (const [width, height] of [
      [256, 200],
      [16, 16],
      [2048, 2048],
    ]) {
      expect(
        checkContactPhoto(jpeg([startOfFrame(width, height)])),
      ).toMatchObject({ problem: 'not-square' })
    }
  })

  it('refuses a photo over the limit', () => {
    const big = segment(0xe0, Buffer.alloc(60_000))
    const tooBig = Buffer.concat([SOI, big, startOfFrame(256, 256), SCAN, EOI])
    expect(tooBig.length).toBeGreaterThan(CONTACT_PHOTO_MAX_BYTES)
    expect(checkContactPhoto(tooBig.toString('base64'))).toMatchObject({
      problem: 'too-large',
    })
    expect(checkContactPhoto('A'.repeat(2_000_000))).toMatchObject({
      problem: 'too-large',
    })
  })
})
