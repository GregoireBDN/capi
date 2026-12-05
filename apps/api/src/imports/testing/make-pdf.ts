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
}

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
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

/** Escapes a PDF literal string (text is Latin-1: é, €… via WinAnsi). */
function escape(text: string): string {
  return text.replace(/[\\()]/g, (c) => `\\${c}`).replace(/€/g, '\\200')
}
