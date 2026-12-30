// Public surface of components/payslips: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { readPayslipPdf } from './queries'
export { PayslipEditor } from './PayslipEditor'
export { SalaryPage } from './SalaryPage'
export type { SalarySearch } from './SalaryPage'
