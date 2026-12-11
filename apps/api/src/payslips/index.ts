// Public surface of the payslips domain: what other domains use. Import
// payslips through this file only; its other files are internal (#971).
export { PayslipsModule } from './payslips.module'
export { isClarifiedPayslip } from './pdf/payslip-pdf.parser'
