/**
 * Writes a small text PDF for tests (#790): synthetic statements are built in
 * the spec itself, never copied from a real document. Helvetica, one text
 * piece per call, positions in points from the page's top left.
 */

export interface PdfTextPiece {
  x: number
  y: number
  text: string
  size?: number
}

export interface MakePdfOptions {
  /** Points; A4 by default. */
  width?: number
  height?: number
  /** It asks for a password nobody knows (#1640). */
  locked?: boolean
}

/** The standard 40-bit lock, with keys that no password opens. */
const LOCK = ` /ID [<00> <00>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${'5a'.repeat(32)}> /U <${'a5'.repeat(32)}> >>`

/** A PDF whose pages hold the given pieces of text. */
export function makePdf(
  pages: PdfTextPiece[][],
  options: MakePdfOptions = {},
): Buffer {
  const width = options.width ?? 595
  const height = options.height ?? 842
  const objects: string[] = []
  const add = (body: string): number => {
    objects.push(body)
    return objects.length
  }
  const catalog = add('') // filled once the pages are known
  const pagesId = add('')
  const font = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  )
  const pageIds: number[] = []
  for (const pieces of pages) {
    const stream = pieces
      .map(
        (piece) =>
          `BT /F1 ${piece.size ?? 9} Tf ${piece.x} ${height - piece.y} Td (${escape(piece.text)}) Tj ET`,
      )
      .join('\n')
    const content = add(
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    )
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`,
      ),
    )
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`
  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'))
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  const lock = options.locked ? LOCK : ''
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${lock} >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

/** Escapes a PDF literal string (text is Latin-1: é, €… via WinAnsi). */
function escape(text: string): string {
  return text.replace(/[\\()]/g, (c) => `\\${c}`).replace(/€/g, '\\200')
}

/**
 * A one-page PDF whose content stream is `data`, already encoded with
 * `filters` (e.g. `['/FlateDecode']`): for the decompression bomb specs
 * (#820). The page shows one line of text before the stream's own.
 */
export function makePdfWithStream(data: Buffer, filters: string[]): Buffer {
  const parts: Buffer[] = []
  const offsets: number[] = []
  let length = 0
  const push = (chunk: Buffer | string) => {
    const buffer =
      typeof chunk === 'string' ? Buffer.from(chunk, 'latin1') : chunk
    parts.push(buffer)
    length += buffer.length
  }
  const object = (id: number, body: (Buffer | string)[]) => {
    offsets[id - 1] = length
    push(`${id} 0 obj\n`)
    for (const chunk of body) push(chunk)
    push('\nendobj\n')
  }
  const text = 'BT /F1 9 Tf 50 780 Td (ZZ fictif) Tj ET\n'
  push('%PDF-1.4\n')
  object(1, ['<< /Type /Catalog /Pages 2 0 R >>'])
  object(2, ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'])
  object(3, [
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents [5 0 R 6 0 R] >>',
  ])
  object(4, [
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ])
  object(5, [`<< /Length ${text.length} >>\nstream\n${text}\nendstream`])
  object(6, [
    `<< /Length ${data.length} /Filter [${filters.join(' ')}] >>\nstream\n`,
    data,
    '\nendstream',
  ])
  const xref = length
  push(`xref\n0 7\n0000000000 65535 f \n`)
  for (const offset of offsets) {
    push(`${String(offset).padStart(10, '0')} 00000 n \n`)
  }
  push(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return Buffer.concat(parts)
}
