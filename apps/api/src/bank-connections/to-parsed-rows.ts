import type { ParsedRow } from '#/imports'
import type { BankOperation } from './bank-connector'

/**
 * A connection's operations as the rows of a file, so dedupe, continuity,
 * reconciliation and rules run on them unchanged (ADR 0014).
 */
export function toParsedRows(operations: BankOperation[]): ParsedRow[] {
  return operations.map(({ label, ...operation }, index) => ({
    lineNumber: index + 1,
    ...operation,
    rawLabel: label,
  }))
}
