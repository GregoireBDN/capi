import type { FileReader } from '#/common/files/file-reader'
import type { PdfDocument } from '#/imports'
import {
  isClarifiedPayslip,
  parsePayslipPdf,
  type PayslipReading,
} from './payslip-pdf.parser'

/**
 * The payslip PDF (#792), registered by the payslips module with the
 * document readers: the import's `identify` recognises it without knowing
 * this domain (#974).
 */
export const payslipReader: FileReader<PdfDocument, PayslipReading, 'payslip'> =
  {
    format: 'payslip',
    accepts: ({ pages }) => isClarifiedPayslip(pages),
    read: ({ pages }) => parsePayslipPdf(pages),
  }
