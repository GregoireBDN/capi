import { blindIndex } from '#/common/encryption/field-encryption'
import { textIndexFor } from '#/common/encryption/user-text'
import { encryptedColumnName } from '#/database/schema/encrypted'
import type { PayslipLineDto } from './dto/payslip.dto'

/**
 * Whether the gross and the lines printed under it give the net before tax
 * (#842): each contribution, the mutuelle, the meal vouchers deducted.
 */
export function linesAddUp(input: {
  grossCents: number
  netBeforeTaxCents: number
  lines?: PayslipLineDto[]
}): boolean {
  const after = (input.lines ?? [])
    .filter((line) => line.group !== 'pay')
    .reduce((sum, line) => sum + (line.employeeCents ?? 0), 0)
  return input.grossCents + after === input.netBeforeTaxCents
}

const EMPLOYER_COLUMN = encryptedColumnName('payslips', 'employer')

/**
 * Keyed hash of an employer, unique per month while encrypted: under the
 * user's key when the employer is written under it (#839, `textIndexFor`),
 * else the server's blind index (#569).
 */
export function payslipEmployerHash(employer: string): string {
  return (
    textIndexFor(EMPLOYER_COLUMN, employer) ??
    blindIndex(EMPLOYER_COLUMN, employer)
  )
}

/** Both hashes an employer's payslips may carry (before and after the move). */
export function employerHashes(employer: string): string[] {
  return [
    ...new Set([
      payslipEmployerHash(employer),
      blindIndex(EMPLOYER_COLUMN, employer),
    ]),
  ]
}
