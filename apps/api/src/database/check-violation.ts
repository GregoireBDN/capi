/** A database refusal of a rule (`check_violation`), a trigger's included. */
export function isCheckViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | undefined
  return e?.code === '23514' || e?.cause?.code === '23514'
}
