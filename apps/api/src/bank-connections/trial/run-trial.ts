import { randomUUID } from 'node:crypto'
import { DAY_MS } from '#/common/durations'
import type { ParsedRow } from '#/imports'
import type {
  BankConnector,
  BankConsent,
  ConnectedAccount,
} from '../bank-connector'
import { toParsedRows } from '../to-parsed-rows'
import { compareSources, formatDifferences } from './compare-dates'
import { compareWithExport, daysOf } from './compare-with-export'
import {
  codeFromAddress,
  formatTrial,
  type TrialOptions,
  TrialUsageError,
} from './trial-cli'

/** The terminal, as the trial uses it (specs answer in its place). */
export interface TrialTerminal {
  say(text: string): void
  ask(question: string): Promise<string>
}

export interface TrialInput {
  options: Pick<TrialOptions, 'bank' | 'redirectUrl'>
  /** The CIC export's rows. */
  exportRows: ParsedRow[]
}

/**
 * One reading of the user's own account, compared with a CIC export (#1311):
 * consent at the bank, read, count, end the consent. Writes nothing.
 */
export async function runTrial(
  connector: BankConnector,
  terminal: TrialTerminal,
  { options, exportRows }: TrialInput,
): Promise<void> {
  const days = daysOf(exportRows)
  if (!days) throw new TrialUsageError('The CSV export has no operation')

  const banks = await connector.listBanks('FR')
  const bank = banks.find(
    ({ name }) => name.toLowerCase() === options.bank.toLowerCase(),
  )
  if (!bank) {
    throw new TrialUsageError(
      `No bank named « ${options.bank} ». In France: ${banks.map(({ name }) => name).join(', ')}`,
    )
  }
  terminal.say(
    `${bank.name}: a consent lasts ${bank.maxConsentDays ?? 'an unknown number of'} days at most.`,
  )

  const state = randomUUID()
  const { url } = await connector.startConsent({
    bank,
    // One reading: no need for more.
    validUntil: new Date(Date.now() + DAY_MS),
    redirectUrl: options.redirectUrl,
    state,
  })
  terminal.say(
    `\nOpen this address and sign in at your bank:\n\n${url}\n\nIt ends on a page that does not load: that is expected.`,
  )
  const address = await terminal.ask('Paste the full address of that page: ')
  const consent = await connector.finishConsent(codeFromAddress(address, state))
  try {
    const account = await chooseAccount(terminal, consent)
    const read = await connector.readOperations(account.ref, days)
    const comparison = compareWithExport(
      toParsedRows(read.operations),
      exportRows,
    )
    const differences = compareSources(read.operations, exportRows)
    terminal.say(
      `\n${formatTrial(read, comparison)}\n\n${formatDifferences(differences)}\n`,
    )
  } finally {
    await endConsent(connector, terminal, consent)
  }
}

async function chooseAccount(
  terminal: TrialTerminal,
  { accounts }: BankConsent,
): Promise<ConnectedAccount> {
  if (accounts.length === 0) {
    throw new TrialUsageError(
      'No account came back: link it to the application in the control panel first',
    )
  }
  if (accounts.length === 1) return accounts[0]
  accounts.forEach(({ kind, currency }, index) =>
    terminal.say(`  ${index + 1}. ${kind}, ${currency}`),
  )
  const answer = await terminal.ask('Which account is the export of? ')
  const account = accounts[Number(answer) - 1]
  if (!account) throw new TrialUsageError('No such account')
  return account
}

/** Never hides why the reading failed: says it when the consent stays. */
async function endConsent(
  connector: BankConnector,
  terminal: TrialTerminal,
  { ref, validUntil }: BankConsent,
): Promise<void> {
  try {
    await connector.endConsent(ref)
    terminal.say('Consent ended: nothing can be read any more.')
  } catch {
    terminal.say(
      `The consent could not be ended: it stops by itself on ${validUntil.toISOString().slice(0, 10)}.`,
    )
  }
}
