import { DocumentReaders, type PdfDocument } from '#/imports'
import { readPdfText } from '#/imports/pdf/pdf-text'
import { cicStatementPdf } from '#/imports/testing/cic-pdf-fixture'
import { describeFileReaders } from '#/imports/testing/file-reader-contract'
import { makePdf } from '#/imports/testing/make-pdf'
import { makePayslipPdf } from '../testing/payslip-pdf-fixture'
import { payslipReader } from './payslip.reader'

const pdf = async (bytes: Buffer): Promise<PdfDocument> => ({
  pages: await readPdfText(bytes),
})

/** As the payslips module registers it when the API starts. */
const documents = new DocumentReaders()
documents.register(payslipReader)

describeFileReaders('Document', {
  readers: documents,
  samples: async () => [
    { format: 'payslip', file: await pdf(makePayslipPdf()) },
  ],
  others: async () => [
    { pages: [] },
    await pdf(makePdf([[{ x: 50, y: 700, text: 'Une autre lettre' }]])),
    await pdf(
      cicStatementPdf([
        {
          title: 'C/C ZZ COMPTE TEST',
          openingCents: 0,
          openingDate: '30/09/2026',
          closingDate: '31/10/2026',
          rows: [{ date: '02/10/2026', label: ['VIR ZZ'], cents: 100 }],
        },
      ]),
    ),
  ],
})
