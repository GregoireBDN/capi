import { basename, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { OperationsRead } from '../bank-connector'
import type { Comparison } from './compare-with-export'

/** Arguments and printed text of `pnpm --filter @capi/api bank:try`. */

export const USAGE = `Usage: pnpm --filter @capi/api bank:try -- --key <app.pem> --csv <export.csv> [options]

Reads your own bank account once through Enable Banking and compares it with a
CIC CSV export of the same days. Prints counts only, writes nothing, and ends
the consent when done.

Options:
  --key <path>        The application's private key, as downloaded (its name is
                      the application id). Keep it outside the repository.
  --csv <path>        A CIC CSV export of the same account
  --app <id>          The application id, when the key file was renamed
  --bank <name>       Bank name as Enable Banking lists it (default: CIC)
  --redirect <url>    The application's redirect URL
                      (default: https://localhost/capi)
  --help              Show this help`

export class TrialUsageError extends Error {}

export interface TrialOptions {
  key: string
  csv: string
  applicationId: string
  bank: string
  redirectUrl: string
}

/**
 * Parses the arguments, relative paths resolved against `baseDir`; null for
 * `--help`.
 *
 * @throws {TrialUsageError} on unknown or missing arguments.
 */
export function parseTrialArgs(
  argv: readonly string[],
  baseDir: string,
): TrialOptions | null {
  const values = readArgs(argv[0] === '--' ? argv.slice(1) : [...argv])
  if (values.help) return null
  if (!values.key) throw new TrialUsageError('--key <app.pem> is required')
  if (!values.csv) throw new TrialUsageError('--csv <export.csv> is required')
  return {
    key: resolve(baseDir, values.key),
    csv: resolve(baseDir, values.csv),
    applicationId: values.app ?? basename(values.key, '.pem'),
    bank: values.bank,
    redirectUrl: values.redirect,
  }
}

function readArgs(args: string[]) {
  try {
    return parseArgs({
      args,
      options: {
        key: { type: 'string' },
        csv: { type: 'string' },
        app: { type: 'string' },
        bank: { type: 'string', default: 'CIC' },
        redirect: { type: 'string', default: 'https://localhost/capi' },
        help: { type: 'boolean' },
      },
    }).values
  } catch (error) {
    throw new TrialUsageError(error instanceof Error ? error.message : 'Usage')
  }
}

/**
 * The `code` of the address the bank's page came back to.
 *
 * @throws {TrialUsageError} when it is not the answer to this request.
 */
export function codeFromAddress(address: string, state: string): string {
  let params: URLSearchParams
  try {
    params = new URL(address.trim()).searchParams
  } catch {
    throw new TrialUsageError('That is not a full address (https://…)')
  }
  if (params.get('state') !== state) {
    throw new TrialUsageError('That address does not answer this request')
  }
  const code = params.get('code')
  if (!code) throw new TrialUsageError('The bank did not give its consent')
  return code
}

/** Counts and days only: no label, amount, balance or account number. */
export function formatTrial(
  read: OperationsRead,
  comparison: Comparison,
): string {
  const { days } = comparison
  const balances = { true: 'yes', false: 'no', null: 'not checkable' }
  return [
    `Operations read          ${read.operations.length}`,
    `  pending, left out      ${read.pending}`,
    `  unreadable             ${unreadableText(read)}`,
    days
      ? `Days compared            ${days.from} to ${days.to}`
      : 'Days compared            none in common',
    `  in the connection      ${comparison.connection}`,
    `  in the export          ${comparison.export}`,
    `Already known (exact)    ${comparison.exact}`,
    `Probable duplicates      ${comparison.probable}`,
    `Would come in twice      ${comparison.sameDayOtherLabel + comparison.nearDay}`,
    `  same day, other label  ${comparison.sameDayOtherLabel}`,
    `  a few days apart       ${comparison.nearDay}`,
    `Only in the connection   ${comparison.onlyConnection}`,
    `Only in the export       ${comparison.onlyExport}`,
    `With a running balance   ${comparison.withBalance}`,
    `  balances follow        ${balances[`${comparison.balancesFollow}`]}`,
  ].join('\n')
}

function unreadableText({ unreadable }: OperationsRead): string {
  const reasons = Object.entries(unreadable).map(
    ([reason, count]) => `${count} (${reason})`,
  )
  return reasons.length === 0 ? '0' : reasons.join(', ')
}
