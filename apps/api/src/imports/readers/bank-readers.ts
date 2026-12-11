import { cicCsvReader } from '#/imports/parsers/cic-csv.reader'
import { cicPdfReader } from '#/imports/parsers/cic-pdf.reader'
import {
  savedProfileReader,
  standardCsvReader,
} from '#/imports/profiles/profile.readers'
import type { BankFile, BankReading } from './bank-file'
import { FileReaders } from '#/common/files/file-reader'
import type { UploadSource } from '#/imports/dto/import.dto'

/**
 * The bank export readers, in the order a file is recognised (#974): a
 * saved profile first, so a header the owner mapped by hand keeps its
 * mapping, then the CIC export, the standard format, the CIC statement PDF.
 * A new bank format adds its adapter here.
 */
export function bankReaders(): FileReaders<
  BankFile,
  BankReading,
  UploadSource
> {
  return new FileReaders([
    savedProfileReader,
    cicCsvReader,
    standardCsvReader,
    cicPdfReader,
  ])
}
