/**
 * Minimal RFC 4180 reader, first written for the Google Sheets CSV export and
 * shared by the crypto exports and the import profiles (#431): `,`-separated
 * by default, fields optionally wrapped in double quotes, `""` is an escaped
 * quote, and a quoted field may span several lines. Pure: no I/O, no logging.
 */

export interface CsvRecord {
  /** 1-based physical line the record starts on. */
  lineNumber: number
  fields: string[]
}

export interface CsvReadResult {
  records: CsvRecord[]
  /** Start lines of records whose quoted field is never closed. */
  unterminatedLines: number[]
}

/** `Durée` → `duree`, `UTC_Time` → `utc time`, trims and collapses spaces. */
export function headerKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .trim()
}

const DEFAULT_SEPARATOR = ','

export interface ReadCsvOptions {
  /**
   * Stop after this many records: a reader looking for a header reads the
   * first lines only, never the whole file (#859).
   */
  maxRecords?: number
  /** Start at this line, `at` its first character (the file's start by default). */
  from?: CsvLineStart
}

/** The start of a text, after its BOM if any. */
function firstLine(text: string): CsvLineStart {
  return { at: text.charCodeAt(0) === 0xfeff ? 1 : 0, lineNumber: 1 }
}

/** Where a physical line starts in a text. */
export interface CsvLineStart {
  /** Index of its first character. */
  at: number
  /** 1-based. */
  lineNumber: number
}

/**
 * Splits `text` into records on `separator` (one character). A record whose quoted field is still open at
 * the end of the input is reported in `unterminatedLines` and reading resumes
 * on the next physical line, so one stray quote does not swallow the rest of
 * the file.
 *
 * Blank records (every field empty or whitespace, see `isBlankRecord`) are
 * never returned, and an empty line is skipped before any record is built:
 * a file of blank lines costs no memory (#859).
 */
export function readCsv(
  text: string,
  separator: string = DEFAULT_SEPARATOR,
  options: ReadCsvOptions = {},
): CsvReadResult {
  const maxRecords = options.maxRecords ?? Number.POSITIVE_INFINITY
  const separatorCode = separator.charCodeAt(0)
  const records: CsvRecord[] = []
  const unterminatedLines: number[] = []
  let { at: pos, lineNumber: line } = options.from ?? firstLine(text)

  while (pos < text.length && records.length < maxRecords) {
    // An empty line: skipped without building a record.
    const first = text.charCodeAt(pos)
    if (first === LF || first === CR) {
      pos += first === CR && text.charCodeAt(pos + 1) === LF ? 2 : 1
      line++
      continue
    }
    const start = { pos, line }
    const fields: string[] = []
    let field = ''
    let inQuotes = false
    let fieldStarted = false
    let ended = false

    while (pos < text.length) {
      const ch = text[pos]
      if (inQuotes) {
        // A run of plain characters is copied at once: one string per run,
        // not one per character (a 5 MB cell built character by character
        // took hundreds of MB, #859).
        const end = runEnd(text, pos, QUOTE)
        if (end > pos) {
          field += text.slice(pos, end)
          pos = end
          continue
        }
        if (ch === '"') {
          if (text[pos + 1] === '"') {
            field += '"'
            pos += 2
          } else {
            inQuotes = false
            pos++
          }
          continue
        }
        if (ch === '\r' || ch === '\n') line++
        if (ch === '\r' && text[pos + 1] === '\n') {
          field += '\n'
          pos += 2
          continue
        }
        field += ch === '\r' ? '\n' : ch
        pos++
        continue
      }
      if (ch === '"' && !fieldStarted) {
        inQuotes = true
        fieldStarted = true
        pos++
        continue
      }
      if (ch === separator) {
        fields.push(field)
        field = ''
        fieldStarted = false
        pos++
        continue
      }
      if (ch === '\r' || ch === '\n') {
        pos += ch === '\r' && text[pos + 1] === '\n' ? 2 : 1
        line++
        ended = true
        break
      }
      // Lenient: text after a closing quote is kept (`"abc"def` → `abcdef`);
      // a quote inside a started field is a plain character.
      const end = runEnd(text, pos + 1, separatorCode)
      field += text.slice(pos, end)
      fieldStarted = true
      pos = end
    }

    if (inQuotes) {
      unterminatedLines.push(start.line)
      pos = nextLineStart(text, start.pos)
      line = start.line + 1
      continue
    }
    fields.push(field)
    const record = { lineNumber: start.line, fields }
    if (!isBlankRecord(record)) records.push(record)
    if (!ended) break
  }

  return { records, unterminatedLines }
}

const QUOTE = 0x22
const CR = 0x0d
const LF = 0x0a

/**
 * First position from `from` holding a line break or `stop` (a character
 * code), or the text's end. A plain loop: `indexOf` per stop would rescan
 * the rest of the text for a character that never comes.
 */
function runEnd(text: string, from: number, stop: number): number {
  let end = from
  while (end < text.length) {
    const code = text.charCodeAt(end)
    if (code === stop || code === CR || code === LF) break
    end++
  }
  return end
}

function nextLineStart(text: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text[i] === '\n') return i + 1
    if (text[i] === '\r') return text[i + 1] === '\n' ? i + 2 : i + 1
  }
  return text.length
}

/** True when every field is empty or whitespace (Sheets pads blank rows). */
export function isBlankRecord(record: CsvRecord): boolean {
  return record.fields.every((f) => f.trim() === '')
}
