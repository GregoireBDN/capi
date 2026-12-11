import type { AccountType } from '#/database/schema/domain-enums'
import type { ParseResult } from '#/imports/parsers/parsed-row'
import type { PdfPage } from '#/imports/pdf/pdf-text'
import type { HeaderReader } from '#/imports/profiles/detect-format'
import type {
  CsvProfile,
  StoredCsvProfile,
} from '#/imports/profiles/profile.types'
import type { UploadSource } from '#/imports/dto/import.dto'
import type { FileReader } from '#/common/files/file-reader'

/** A bank export uploaded for a preview, as the bank readers see it. */
export interface BankFile {
  bytes: Buffer
  /** A PDF's text, read on the server; absent for a CSV. */
  pages?: PdfPage[]
  /** A CSV's header under each reading option, decoded once (#859). */
  header?: HeaderReader
  /** The user's saved profiles, looked for first (#431). */
  profiles?: StoredCsvProfile[]
  /** The profile asked for (by its id, or the standard format checked). */
  profile?: CsvProfile & { id?: string }
  /** The account the rows go to: a PDF holds checking and savings. */
  accountType?: AccountType
  /** A statement PDF of several accounts: the one to read (#793). */
  statement?: number
}

/** Bank rows, with the statement number and the saved profile used. */
export interface BankReading extends ParseResult {
  number?: string
  profileId?: string
}

export type BankReader = FileReader<BankFile, BankReading, UploadSource>
