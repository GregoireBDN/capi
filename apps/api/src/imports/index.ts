// Public surface of the imports domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { endOfDayBalance } from './dedupe/continuity'
export {
  computeDedupeHashes,
  KEYED_HASH_PREFIX,
  rekeyDedupeHashes,
} from './dedupe/dedupe'
export {
  assertReportPathAllowed,
  buildReport,
  CliUsageError,
  describeError,
  findRepoRoot,
  formatSummary,
  parseCliArgs,
  USAGE,
} from './history/cli'
export {
  decodeUtf8,
  parseHistoryBalancesCsv,
  parseHistoryTransactionsCsv,
} from './history/history-csv.parser'
export { runHistoryImport } from './history/history-import'
export { parseAccountMapping, parseCategoryOverrides } from './history/mapping'
export { normalizeLabel } from './normalize/label'
export { parseCicCsv, parseFrenchDate } from './parsers/cic-csv.parser'
export type { ParsedRow } from './parsers/parsed-row'
export {
  isPdf,
  type PdfLine,
  type PdfPage,
  PdfReadError,
  pdfReadHttpError,
  readPdfText,
} from './pdf/pdf-text'
export { detectFormat } from './profiles/detect-format'
export { inspectCsv } from './profiles/inspect'
export { parseCashCsv } from './profiles/parse-with-profile'
export { parseAmountToCents } from './profiles/values'
export { standardProfileFor } from './profiles/standard-format'
export { DocumentReaders, type PdfDocument } from './readers/document-readers'
export { FileReadersModule } from './readers/readers.module'
export { MANUAL_MATCH_TOLERANCE_DAYS } from './reconcile/manual-match'
export {
  assertImportLineCap,
  exceedsLineCap,
  IMPORT_MAX_LINES,
} from './upload/line-cap'
export {
  IMPORT_FILE_FIELD,
  IMPORT_FILE_MAX_BYTES,
  readMultipartUpload,
  registerMultipart,
} from './upload/multipart'
