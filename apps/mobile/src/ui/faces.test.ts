import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { describe, expect, it } from 'vitest'

const FONTS = join(__dirname, '../../assets/fonts')

/** Whether a TrueType file has a drawing for `letter` (its `cmap`, format 4). */
function draws(font: Buffer, letter: number): boolean {
  const tables = Array.from(
    { length: font.readUInt16BE(4) },
    (_, i) => 12 + i * 16,
  )
  const entry = tables.find(
    (at) => font.toString('latin1', at, at + 4) === 'cmap',
  )!
  const cmap = font.readUInt32BE(entry + 8)
  const maps = Array.from(
    { length: font.readUInt16BE(cmap + 2) },
    (_, i) => cmap + font.readUInt32BE(cmap + 8 + i * 8),
  )
  const map = maps.find((at) => font.readUInt16BE(at) === 4)!
  const ends = font.readUInt16BE(map + 6)
  return Array.from({ length: ends / 2 }, (_, i) => map + 14 + i * 2).some(
    (at) =>
      font.readUInt16BE(at) >= letter &&
      font.readUInt16BE(at + ends + 2) <= letter,
  )
}

describe("the app's faces", () => {
  // Without it an iPhone draws an empty box for every hidden amount.
  it.each(readdirSync(FONTS).filter((file) => file.endsWith('.ttf')))(
    '%s holds the stars of a hidden amount',
    (file) => {
      const font = readFileSync(join(FONTS, file))
      expect(draws(font, HIDDEN_AMOUNT.codePointAt(0)!)).toBe(true)
      expect(draws(font, 0xe001)).toBe(false)
    },
  )
})
