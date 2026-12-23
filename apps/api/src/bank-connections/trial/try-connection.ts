import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { describeError, parseCicCsv } from '#/imports'
import { EnableBankingConnector } from '../enable-banking/enable-banking.connector'
import { runTrial } from './run-trial'
import { parseTrialArgs, TrialUsageError, USAGE } from './trial-cli'

/**
 * Tries a bank connection on the owner's own account, from their computer
 * (#1311, docs/runbooks/bank-connection-trial.md). See `--help`.
 */
async function main() {
  const baseDir = process.env.INIT_CWD ?? process.cwd()
  const options = parseTrialArgs(process.argv.slice(2), baseDir)
  if (!options) {
    console.log(USAGE)
    return
  }
  const { rows, issues } = parseCicCsv(readInput(options.csv, '--csv'))
  if (issues.length > 0) {
    console.log(`${issues.length} line(s) of the export could not be read.`)
  }
  const connector = new EnableBankingConnector({
    applicationId: options.applicationId,
    privateKey: readInput(options.key, '--key').toString('utf8'),
  })
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  })
  try {
    await runTrial(
      connector,
      {
        say: (text) => console.log(text),
        ask: (question) => terminal.question(question),
      },
      { options, exportRows: rows },
    )
  } finally {
    terminal.close()
  }
}

function readInput(path: string, flag: string): Buffer {
  try {
    return readFileSync(path)
  } catch {
    throw new TrialUsageError(`Cannot read the ${flag} file`)
  }
}

main().catch((error: unknown) => {
  console.error(`Error: ${describeError(error)}`)
  if (error instanceof TrialUsageError) console.error('\nSee --help')
  process.exit(1)
})
