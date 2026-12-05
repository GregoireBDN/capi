import { describe, expect, it } from 'vitest'

import { makePdf } from '#/imports/testing/make-pdf'

import {
  groupLines,
  isPdf,
  PDF_MAX_PAGES,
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
