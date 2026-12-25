import { payslipFiling } from '@capi/shared/payslip-vault'
import { fileDocument } from '#/components/documents'

/**
 * Keeps a payslip's PDF in the vault (#842, #789), filed under its month:
 * sealed to the user's key, so the vault need not be open. The same PDF is
 * kept once (the vault says `duplicate`).
 */
export function filePayslipPdf(file: File, month: string) {
  return fileDocument({ ...payslipFiling(month), file })
}
