import { Injectable } from '@nestjs/common'
import type { PdfPage } from '#/imports/pdf/pdf-text'
import { FileReaders } from '#/common/files/file-reader'

/** A PDF as the document readers see it: its text, read on the server. */
export interface PdfDocument {
  pages: PdfPage[]
}

/**
 * What a PDF other than a bank statement can be (a payslip, #792): one of
 * `IDENTIFIED_KINDS`, which `identify` answers.
 */
type DocumentKind = 'payslip'

/**
 * The readers of documents other domains own (#974): `identify` asks them
 * what a PDF is, without importing those domains. Each module registers its
 * own when it starts (the payslips module its payslip reader).
 */
@Injectable()
export class DocumentReaders extends FileReaders<
  PdfDocument,
  unknown,
  DocumentKind
> {
  constructor() {
    super()
  }
}
