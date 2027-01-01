import { BadRequestException } from '@nestjs/common'
import { isImportedAccount } from '#/accounts'
import { accountsTable } from '#/database/schema'
import { parisToday } from '#/common/calendar'
import { findReceiptDay } from '#/common/printed/printed-days'
import { receiptTotal, spaces } from '#/common/printed/printed-receipt'
import { statementNumberHashes } from '#/imports/identify/statement-number'
import {
  CicPdfFormatError,
  parseCicPdfStatements,
} from '#/imports/parsers/cic-pdf.parser'
import type { PdfPage } from '#/imports/pdf/pdf-text'
import { parseAmountToCents } from '#/imports/profiles/values'
import { periodOf } from '#/imports/preview/build-preview'
import type { IdentifiedDocumentDto } from './dto/import.dto'
import type { Executor } from './import-detail'

type Statement = ReturnType<typeof parseCicPdfStatements>[number]
type Target = Awaited<ReturnType<typeof importableAccounts>>[number]

/** The statements of a CIC PDF; a layout it cannot read is a 400. */
function statementsOf(pages: PdfPage[]): Statement[] {
  try {
    return parseCicPdfStatements(pages)
  } catch (error) {
    if (error instanceof CicPdfFormatError) {
      throw new BadRequestException(error.message)
    }
    throw error
  }
}

/** The accounts a statement can go to: fed by imports, not archived. */
async function importableAccounts(executor: Executor) {
  const accounts = await executor
    .select({
      id: accountsTable.id,
      type: accountsTable.type,
      balanceOnly: accountsTable.balanceOnly,
      archivedAt: accountsTable.archivedAt,
      statementNumberHash: accountsTable.statementNumberHash,
    })
    .from(accountsTable)
    .orderBy(accountsTable.position, accountsTable.createdAt)
  return accounts.filter(
    (account) => isImportedAccount(account) && !account.archivedAt,
  )
}

/**
 * Where a statement goes: the account its number was imported into before,
 * else the only account of its kind with no number yet, when the PDF holds
 * one statement of that kind (never two on one account).
 */
function targetOf(statement: Statement, all: Statement[], accounts: Target[]) {
  const hashes = new Set(statementNumberHashes(statement.number))
  const known = accounts.find(
    (account) =>
      account.statementNumberHash !== null &&
      hashes.has(account.statementNumberHash),
  )
  if (known) return { accountId: known.id, matchedBy: 'number' as const }
  const sameKind = all.filter((s) => s.kind === statement.kind)
  const free = accounts.filter(
    (account) =>
      account.type === statement.kind && account.statementNumberHash === null,
  )
  return sameKind.length === 1 && free.length === 1
    ? { accountId: free[0].id, matchedBy: 'kind' as const }
    : { accountId: null, matchedBy: null }
}

/** What only a bank's statement says: another bank's, here. */
const STATEMENT_WORDS =
  /relev[ée]s? (?:de (?:vos |votre )?comptes?|bancaires?)\b|\b(?:ancien|nouveau) solde\b|\bsolde (?:cr[ée]diteur|d[ée]biteur)\b/iu

/**
 * A PDF Capi does not know, with the total and the day it prints when it
 * reads like a receipt or an invoice (#1640): enough to find the operation
 * that paid it, never to choose one. Another bank's statement has payments
 * and totals too, and is no receipt (#1676).
 */
export function unknownDocument(pages: PdfPage[]): IdentifiedDocumentDto {
  const lines = pages.flatMap((page) =>
    page.lines.map(({ text }) => spaces(text)).filter(Boolean),
  )
  const isStatement = lines.some((line) => STATEMENT_WORDS.test(line))
  const total = isStatement ? null : receiptTotal(lines)
  const amountCents =
    total?.currency === 'EUR'
      ? Math.abs(parseAmountToCents(total.amount, null))
      : 0
  if (amountCents === 0) return { kind: 'unknown', statements: [] }
  const day = findReceiptDay(lines.join('\n'), parisToday())
  return {
    kind: 'unknown',
    receipt: { amountCents, day },
    statements: [],
  }
}

/** One entry per account a CIC statement PDF holds, with where it goes. */
export async function identifyStatements(
  executor: Executor,
  pages: PdfPage[],
): Promise<IdentifiedDocumentDto> {
  const statements = statementsOf(pages)
  const accounts = await importableAccounts(executor)
  return {
    kind: 'bank_statement',
    statements: statements.map((statement, index) => {
      const { periodStart, periodEnd } = periodOf(statement.rows)
      return {
        index,
        accountKind: statement.kind,
        ...targetOf(statement, statements, accounts),
        periodStart,
        periodEnd,
        rowCount: statement.rows.length,
      }
    }),
  }
}
