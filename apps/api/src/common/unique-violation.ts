/** Postgres' code for a unique key refusing a row. */
const UNIQUE_VIOLATION = '23505'

interface PostgresError {
  code?: string
  constraint_name?: string
  cause?: PostgresError
}

/**
 * Whether `error` is the unique key `constraint` refusing a row: what a
 * check before the write cannot see when two requests race (#1748). Run the
 * write in its own `db.transaction(...)`, so the request's own transaction
 * survives the refusal, and answer what the check before it answers.
 */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const outer = error as PostgresError | null
  const found = outer?.code === UNIQUE_VIOLATION ? outer : outer?.cause
  return (
    found?.code === UNIQUE_VIOLATION && found.constraint_name === constraint
  )
}
