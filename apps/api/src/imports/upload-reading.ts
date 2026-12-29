import { BadRequestException } from '@nestjs/common'
import { CicCsvFormatError } from '#/imports/parsers/cic-csv.parser'
import { CicPdfFormatError } from '#/imports/parsers/cic-pdf.parser'
import {
  isPdf,
  pdfReadHttpError,
  PdfReadError,
  readPdfText,
  type PdfPage,
} from '#/imports/pdf/pdf-text'
import { HeaderReader } from '#/imports/profiles/detect-format'
import type { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import type { CsvProfile } from '#/imports/profiles/profile.types'
import {
  CsvFormatError,
  decodeCsv,
  tableOf,
} from '#/imports/profiles/read-table'
import { standardProfileFor } from '#/imports/profiles/standard-format'
import type {
  BankFile,
  BankReader,
  BankReading,
} from '#/imports/readers/bank-file'
import { bankReaders } from '#/imports/readers/bank-readers'
import { assertImportLineCap } from '#/imports/upload/line-cap'
import type { IdentifiedDocumentDto, UploadSource } from './dto/import.dto'

/** Start of the 400 message for a file no reader recognises. */
const UNRECOGNISED_FORMAT_MESSAGE = 'Unrecognised CSV format'

/** Start of the 400 message for a PDF no reader recognises (#790). */
const UNRECOGNISED_PDF_MESSAGE = 'Unrecognised PDF format'

/** Every bank format, in the order a file is recognised (#974). */
export const BANK_READERS = bankReaders()

/** The reader a file goes through, and the file as it sees it. */
export interface Reading {
  reader: BankReader
  file: BankFile
}

/** What an upload says about how to read it. */
export interface UploadAsk {
  source?: UploadSource
  profileId?: string
  buffer: Buffer
}

/** The reader of a format asked for by name. */
function reading(format: UploadSource, file: BankFile): Reading {
  const reader = BANK_READERS.get(format)
  if (!reader) throw new Error(`No reader registered for ${format}`)
  return { reader, file }
}

/** The first bank reader that recognises the file's header. */
async function detected(
  bytes: Buffer,
  profiles: ImportProfilesService,
): Promise<Reading> {
  const file: BankFile = {
    bytes,
    header: new HeaderReader(bytes),
    profiles: await profiles.loadAll(),
  }
  const reader = BANK_READERS.find(file)
  if (!reader) {
    throw new BadRequestException(
      `${UNRECOGNISED_FORMAT_MESSAGE}: neither a CIC export, the standard format nor a saved profile`,
    )
  }
  return { reader, file }
}

/**
 * A PDF's text, read on the server (nothing leaves it), and the CIC
 * statement reader when the layout is CIC's; any other PDF is a 400 that
 * points to the Claude route (#790).
 */
async function pdfReader(bytes: Buffer): Promise<Reading> {
  let pages: PdfPage[]
  try {
    pages = await readPdfText(bytes)
  } catch (error) {
    // The messages name the reason only, never the file's text.
    if (error instanceof PdfReadError) throw pdfReadHttpError(error)
    throw error
  }
  const file: BankFile = { bytes, pages }
  const reader = BANK_READERS.find(file)
  if (!reader) {
    throw new BadRequestException(
      `${UNRECOGNISED_PDF_MESSAGE}: only CIC statements are read; convert other documents to the standard format with Claude`,
    )
  }
  return { reader, file }
}

function standardProfile(buffer: Buffer): CsvProfile | null {
  try {
    const { text, encoding } = decodeCsv(buffer, null)
    // The header only: the rows are read once, by the parser (#859).
    const table = tableOf(text, encoding, null, { headerOnly: true })
    return standardProfileFor(table.headerKeys)
  } catch (error) {
    if (error instanceof CsvFormatError) {
      throw new BadRequestException(error.message)
    }
    throw error
  }
}

/** A CSV read with the source asked for by name, or recognised. */
function namedSource(
  bytes: Buffer,
  source: UploadSource | undefined,
  profiles: ImportProfilesService,
): Reading | Promise<Reading> {
  switch (source) {
    case 'cic_csv':
      return reading('cic_csv', { bytes })
    case 'csv_profile':
      throw new BadRequestException('The csv_profile source needs a profileId')
    case 'standard_csv': {
      const profile = standardProfile(bytes)
      if (!profile) {
        throw new BadRequestException(
          'Not the standard format: the header needs date, amount and label columns',
        )
      }
      return reading('standard_csv', { bytes, profile })
    }
    case undefined:
      return detected(bytes, profiles)
    default:
      // The reader itself refuses a file that is not in its layout.
      return reading(source, { bytes })
  }
}

/**
 * The reader of an upload: the profile asked for, the source asked for, or
 * the format recognised from the header (a saved profile first, then the
 * CIC export, then the standard format).
 */
export async function readerFor(
  input: UploadAsk,
  profiles: ImportProfilesService,
): Promise<Reading> {
  const bytes = input.buffer
  const asksNothing =
    input.source === undefined && input.profileId === undefined
  if (input.source === 'cic_pdf' || (asksNothing && isPdf(bytes))) {
    return pdfReader(bytes)
  }
  // Every CSV reader holds the file's lines in memory: cap them first.
  assertImportLineCap(bytes)
  if (input.profileId === undefined) {
    return namedSource(bytes, input.source, profiles)
  }
  if (input.source !== undefined && input.source !== 'csv_profile') {
    throw new BadRequestException(
      'profileId goes with the csv_profile source only',
    )
  }
  const profile = await profiles.findStored(input.profileId)
  return reading('csv_profile', { bytes, profile })
}

/** Reads with the reader; format errors become 400s naming columns only. */
export function parseWith(reader: BankReader, file: BankFile): BankReading {
  try {
    return reader.read(file)
  } catch (error) {
    // The messages name columns only, never file contents.
    if (
      error instanceof CicCsvFormatError ||
      error instanceof CicPdfFormatError ||
      error instanceof CsvFormatError
    ) {
      throw new BadRequestException(error.message)
    }
    throw error
  }
}

/**
 * A PDF's text for `identify`, or `unknown` when it cannot be read: a scan, a
 * file `locked` by a password or broken (Claude may read it, never
 * guessed). Too large or the reader busy: an error, like the preview's.
 */
export async function pagesToIdentify(
  buffer: Buffer,
): Promise<PdfPage[] | IdentifiedDocumentDto> {
  try {
    return await readPdfText(buffer)
  } catch (error) {
    if (!(error instanceof PdfReadError)) throw error
    if (error.code === 'too_large' || error.code === 'busy') {
      throw pdfReadHttpError(error)
    }
    const locked = error.code === 'encrypted' ? { locked: true } : {}
    return { kind: 'unknown', ...locked, statements: [] }
  }
}
