import type { BankReader } from '#/imports/readers/bank-file'
import { isCicPdfStatement, parseCicPdf } from './cic-pdf.parser'

/** A CIC statement PDF, one account of it read (#790, #793). */
export const cicPdfReader: BankReader = {
  format: 'cic_pdf',
  accepts: (file) => file.pages !== undefined && isCicPdfStatement(file.pages),
  read: (file) =>
    parseCicPdf(
      file.pages ?? [],
      file.accountType === 'savings' ? 'savings' : 'checking',
      file.statement,
    ),
}
