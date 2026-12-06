import { createDeflate, deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { makePdf, makePdfWithStream } from '#/imports/testing/make-pdf'

import {
  groupLines,
  isPdf,
  PDF_MAX_INFLATED_BYTES,
  PDF_MAX_PAGES,
  PDF_MAX_WAITING,
  PdfReadError,
  readPdfText,
} from './pdf-text'

// Synthetic content only: no real statement.
describe('readPdfText', () => {
  it('reads lines top to bottom, pieces left to right, with positions', async () => {
    const pdf = makePdf([
      [
        { x: 400, y: 100, text: '12,50' },
        { x: 50, y: 100, text: '01/03/2026' },
        { x: 120, y: 100, text: 'PAIEMENT CB ZZ MAGASIN' },
        { x: 50, y: 60, text: 'Relevé de compte' },
      ],
      [{ x: 50, y: 80, text: 'Page 2 €' }],
    ])
    const pages = await readPdfText(pdf)
    expect(pages).toHaveLength(2)
    expect(pages[0].width).toBe(595)
    expect(pages[0].lines.map((line) => line.text)).toEqual([
      'Relevé de compte',
      '01/03/2026 PAIEMENT CB ZZ MAGASIN 12,50',
    ])
    const [date, , amount] = pages[0].lines[1].items
    expect(date).toMatchObject({ x: 50, y: 100, text: '01/03/2026' })
    expect(amount.x).toBe(400)
    expect(pages[1].lines[0].text).toBe('Page 2 €')
  })

  it('refuses a file that is not a PDF', async () => {
    await expect(
      readPdfText(Buffer.from('Date;Libellé\n')),
    ).rejects.toMatchObject({ code: 'not_pdf' })
  })

  it('refuses a PDF without text (a scan)', async () => {
    await expect(readPdfText(makePdf([[]]))).rejects.toMatchObject({
      code: 'no_text',
    })
  })

  it('refuses a broken PDF without echoing its bytes', async () => {
    const broken = Buffer.from('%PDF-1.4\nZZ SECRET garbage')
    const error = await readPdfText(broken).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(PdfReadError)
    expect((error as PdfReadError).message).not.toContain('SECRET')
  })

  it(`refuses more than ${PDF_MAX_PAGES} pages`, async () => {
    const pages = Array.from({ length: PDF_MAX_PAGES + 1 }, () => [
      { x: 50, y: 50, text: 'x' },
    ])
    await expect(readPdfText(makePdf(pages))).rejects.toMatchObject({
      code: 'too_large',
    })
  })
})

describe('isPdf', () => {
  it('looks at the magic bytes, not the name', () => {
    expect(isPdf(makePdf([[]]))).toBe(true)
    expect(isPdf(Buffer.from('%PDF'))).toBe(false)
    expect(isPdf(Buffer.from('date;amount;label\n'))).toBe(false)
  })
})

describe('groupLines', () => {
  it('puts pieces a point apart on one line and joins touching pieces', () => {
    const lines = groupLines([
      { x: 10, y: 100.8, width: 20, text: 'ZZ' },
      { x: 30, y: 100, width: 10, text: 'AB' },
      { x: 10, y: 120, width: 10, text: 'next' },
    ])
    expect(lines.map((line) => line.text)).toEqual(['ZZAB', 'next'])
  })
})

/** `size` zero bytes, deflated by chunks: the spec never holds them inflated. */
async function deflatedZeros(size: number): Promise<Buffer> {
  const deflate = createDeflate({ level: 9 })
  const chunks: Buffer[] = []
  deflate.on('data', (chunk: Buffer) => chunks.push(chunk))
  const done = new Promise((resolve) => deflate.on('end', resolve))
  const block = Buffer.alloc(1024 * 1024)
  for (let written = 0; written < size; written += block.length) {
    if (!deflate.write(block)) {
      await new Promise((resolve) => deflate.once('drain', resolve))
    }
  }
  deflate.end()
  await done
  return Buffer.concat(chunks)
}

const MB = 1024 * 1024

// The pentest's file (#573, #820): 199 KB that inflate to 200 MB.
describe('readPdfText and decompression bombs (#820)', () => {
  it('reads a PDF with a FlateDecode content stream', async () => {
    const stream = deflateSync(
      Buffer.from('BT /F1 9 Tf 50 700 Td (ZZ deux) Tj ET'),
    )
    const pages = await readPdfText(makePdfWithStream(stream, ['/FlateDecode']))
    expect(pages[0].lines.map((line) => line.text)).toEqual([
      'ZZ fictif',
      'ZZ deux',
    ])
  })

  it('refuses a stream that inflates past the cap, fast and without holding it', async () => {
    const bomb = makePdfWithStream(await deflatedZeros(200 * MB), [
      '/FlateDecode',
    ])
    expect(bomb.length).toBeLessThan(300 * 1024)
    const before = process.memoryUsage()
    const started = Date.now()
    const error = await readPdfText(bomb).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'too_large' })
    expect(Date.now() - started).toBeLessThan(5_000)
    const after = process.memoryUsage()
    expect(after.arrayBuffers - before.arrayBuffers).toBeLessThan(
      PDF_MAX_INFLATED_BYTES + 8 * MB,
    )
  })

  it('follows chained FlateDecode filters', async () => {
    const twice = deflateSync(await deflatedZeros(64 * MB))
    const error = await readPdfText(
      makePdfWithStream(twice, ['/FlateDecode', '/FlateDecode']),
    ).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'too_large' })
  })

  it('kills the reading process when a filter it cannot measure hides the bomb', async () => {
    // ASCIIHex in front: the raw bytes are not zlib, only pdf.js inflates
    // them, in its own process, killed past its memory limit.
    const hex = Buffer.from(
      (await deflatedZeros(200 * MB)).toString('hex') + '>',
      'latin1',
    )
    const before = process.memoryUsage().rss
    const started = Date.now()
    const error = await readPdfText(
      makePdfWithStream(hex, ['/ASCIIHexDecode', '/FlateDecode']),
    ).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'too_large' })
    expect(Date.now() - started).toBeLessThan(10_000)
    expect(process.memoryUsage().rss - before).toBeLessThan(64 * MB)
  }, 20_000)

  it('kills the reading process when it takes too long', async () => {
    const error = await readPdfText(makePdf([[{ x: 50, y: 50, text: 'x' }]]), {
      timeoutMs: 1,
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'too_large' })
  })

  it(`reads one PDF at a time and refuses past ${PDF_MAX_WAITING} waiting`, async () => {
    const pdf = makePdf([[{ x: 50, y: 50, text: 'ZZ' }]])
    const reads = Array.from({ length: PDF_MAX_WAITING + 2 }, () =>
      readPdfText(pdf).then(
        () => 'read',
        (error: PdfReadError) => error.code,
      ),
    )
    const outcomes = await Promise.all(reads)
    expect(outcomes.filter((outcome) => outcome === 'read')).toHaveLength(
      PDF_MAX_WAITING + 1,
    )
    expect(outcomes.at(-1)).toBe('busy')
  }, 30_000)
})
