// Public surface of the imports domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { checkContinuity } from './dedupe/continuity'
export {
  ConnectionImports,
  ConnectionImportsModule,
} from './connections/connection-imports'
export {
  classifyRows,
  computeDedupeHashes,
  KEYED_HASH_PREFIX,
  rekeyDedupeHashes,
} from './dedupe/dedupe'
export {
  significantTokens,
  tokenOverlap,
} from '#/common/labels/label-similarity'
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
export { parseBnpCsv } from './parsers/bnp-csv.parser'
export { parseCicCsv, parseFrenchDate } from './parsers/cic-csv.parser'
export { parseLclCsv } from './parsers/lcl-csv.parser'
export { parseTradeRepublicCsv } from './parsers/trade-republic-csv.parser'
export { ImportDetailDto } from './dto/import.dto'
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
