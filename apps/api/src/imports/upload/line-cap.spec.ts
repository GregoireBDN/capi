import { BadRequestException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import {
  assertImportLineCap,
  exceedsLineCap,
  IMPORT_MAX_LINES,
  TOO_MANY_LINES_MESSAGE,
} from './line-cap'

const bytes = (text: string) => Buffer.from(text, 'latin1')

describe('import line cap (#859)', () => {
  it('counts \\n, \\r\\n and a lone \\r as one break each', () => {
    expect(exceedsLineCap(bytes(''), 0)).toBe(false)
    expect(exceedsLineCap(bytes('a'), 1)).toBe(false)
    expect(exceedsLineCap(bytes('a\nb'), 1)).toBe(true)
    expect(exceedsLineCap(bytes('a\r\nb\rc\n'), 3)).toBe(false)
    expect(exceedsLineCap(bytes('a\r\nb\rc\nd'), 3)).toBe(true)
  })

  it('does not count a final line break as a line', () => {
    expect(exceedsLineCap(bytes('a\nb\n'), 2)).toBe(false)
    expect(exceedsLineCap(bytes('a\nb\r\n'), 2)).toBe(false)
  })

  it('counts blank lines', () => {
    expect(exceedsLineCap(bytes('h\n\n\n\n'), 3)).toBe(true)
    expect(exceedsLineCap(bytes('\r'.repeat(5)), 4)).toBe(true)
  })

  it('takes a file at the cap and refuses one line more with a 400', () => {
    const atCap = bytes('d;l;a\n'.repeat(IMPORT_MAX_LINES))
    expect(() => assertImportLineCap(atCap)).not.toThrow()
    const over = bytes('d;l;a\n'.repeat(IMPORT_MAX_LINES) + 'x')
    expect(() => assertImportLineCap(over)).toThrow(BadRequestException)
    expect(() => assertImportLineCap(over)).toThrow(TOO_MANY_LINES_MESSAGE)
    expect(TOO_MANY_LINES_MESSAGE).toMatch(
      /^The file has more than 20000 lines/,
    )
  })

  it('scans 5 MB of line breaks in a few ms', () => {
    const big = Buffer.alloc(5 * 1024 * 1024, 0x0a)
    const start = performance.now()
    expect(exceedsLineCap(big)).toBe(true)
    expect(exceedsLineCap(Buffer.alloc(5 * 1024 * 1024, 0x41))).toBe(false)
    expect(performance.now() - start).toBeLessThan(500)
  })
})
