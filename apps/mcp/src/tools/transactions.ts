import { z } from 'zod'
import type {
  TransactionDto,
  TransactionListDto,
  TransactionSummaryDto,
  TransactionsControllerListData,
} from '../api/types.js'
import {
  euros,
  frenchDate,
  frenchMonth,
  signedEuros,
  THIRD_PARTY_NOTE,
  thirdParty,
} from '../format.js'
import { KIND_LABELS } from './labels.js'
import {
  DATE_PATTERN,
  MONTH_PATTERN,
  resolveAccount,
  resolveCategory,
} from './lookup.js'
import { partLabel } from './split-writes.js'
import { accountOf } from './write.js'
import { defineTool, ToolInputError } from './tool.js'

/** One transaction per line, with its id (what the write tools take). */
/** « (remboursé) », « (abandonné) », or the part let go of an open share (#437). */
function shareState(s: TransactionDto['shares'][number]): string {
  if (s.state === 'repaid') return ' (remboursé)'
  if (s.state === 'forgiven') return ' (abandonné)'
  return s.forgivenCents > 0
    ? ` (dont ${euros(s.forgivenCents)} abandonnés)`
    : ''
}

export function transactionLine(t: TransactionDto): string {
  const flags = [
    t.kind === 'transfer' ? 'virement interne' : null,
    t.isOneOff ? 'exceptionnel' : null,
    t.needsReview ? 'à revoir' : null,
    t.manual ? 'saisie manuelle' : null,
  ].filter(Boolean)
  const label =
    t.merchant && t.merchant !== t.rawLabel
      ? `${thirdParty(t.rawLabel)} (${thirdParty(t.merchant)})`
      : thirdParty(t.rawLabel)
  const category = t.category?.name ?? 'sans catégorie'
  const note = t.note ? ` — note : ${thirdParty(t.note)}` : ''
  const suffix = flags.length > 0 ? ` [${flags.join(', ')}]` : ''
  // The owner's other account of a transfer (#296).
  const link = t.counterpartAccountName
    ? ` ${t.amountCents < 0 ? '→' : '←'} ${t.counterpartAccountName}`
    : ''
  // A split shows its parts with the kind each counts with (#357).
  const parts =
    t.splits.length > 0
      ? ` (répartie : ${t.splits
          .map(
            (part) =>
              `${euros(Math.abs(part.amountCents))} ${partLabel({
                categoryId: part.categoryId,
                name: part.category.name,
                kind: part.kind,
                amountCents: part.amountCents,
              })}`,
          )
          .join(' + ')})`
      : ''
  // Money owed on it (#359): who owes what, and repayments it carries.
  const owed = [
    ...t.shares.map((s) =>
      s.direction === 'owed_to_me'
        ? `${thirdParty(s.contactName)} doit ${euros(s.amountCents)}${shareState(s)}`
        : `je dois ${euros(s.amountCents)} à ${thirdParty(s.contactName)}${shareState(s)}`,
    ),
    ...t.repayments.map(
      (r) =>
        `${euros(r.amountCents)} ${r.direction === 'owed_to_me' ? 'remboursés par' : 'remboursés à'} ${thirdParty(r.contactName)}`,
    ),
  ]
  const owedText = owed.length > 0 ? ` (partage : ${owed.join(', ')})` : ''
  return `- ${frenchDate(t.bookingDate)} · ${signedEuros(t.amountCents)} · ${label} · ${category}${parts}${owedText} · ${accountOf(t)}${link}${suffix}${note} · id ${t.id}`
}

/** What a search can keep: a kind, or the refunds, which are none (#1834). */
const SEARCH_KIND_LABELS = { ...KIND_LABELS, refund: 'remboursements' }

function kindFilter(kind: keyof typeof SEARCH_KIND_LABELS | undefined) {
  return kind === 'refund' ? { refund: true } : { kind }
}

export const searchTransactionsTool = defineTool({
  name: 'search_transactions',
  title: 'Rechercher des opérations',
  description:
    'Search booked transactions by month or dates, category, account, text and kind. Rows with their id (negative = money out) and income and expense totals of every match (transfers never count).',
  inputSchema: {
    month: z
      .string()
      .regex(MONTH_PATTERN)
      .optional()
      .describe('YYYY-MM, not with from/to.'),
    from: z
      .string()
      .regex(DATE_PATTERN)
      .optional()
      .describe('From, YYYY-MM-DD.'),
    to: z
      .string()
      .regex(DATE_PATTERN)
      .optional()
      .describe('Until, YYYY-MM-DD.'),
    category: z
      .string()
      .max(100)
      .optional()
      .describe('Category name or slug (list_categories), or "uncategorized".'),
    account: z
      .string()
      .max(100)
      .optional()
      .describe('Account name (accounts_overview).'),
    text: z.string().max(200).optional().describe('In label and merchant.'),
    kind: z
      .enum(['expense', 'income', 'transfer', 'refund'])
      .optional()
      .describe('refund: money back.'),
    sort: z
      .enum(['date_desc', 'date_asc', 'amount_asc', 'amount_desc'])
      .optional()
      .describe('Default date_desc. amount_asc = biggest expenses first.'),
    limit: z.number().int().min(1).max(100).optional().describe('Default 30.'),
    page: z.number().int().min(1).optional().describe('Default 1.'),
  },
  async run({ api }, args) {
    if (args.month && (args.from || args.to)) {
      throw new ToolInputError(
        'Utilisez soit month, soit from/to, pas les deux.',
      )
    }
    const [account, category] = await Promise.all([
      args.account ? resolveAccount(api, args.account) : undefined,
      args.category ? resolveCategory(api, args.category) : undefined,
    ])
    const filters = {
      month: args.month,
      from: args.from,
      to: args.to,
      q: args.text,
      ...kindFilter(args.kind),
      accountId: account?.id,
      categoryId: category?.id,
      uncategorized: category === null ? true : undefined,
    } satisfies TransactionsControllerListData['query']
    const limit = args.limit ?? 30
    const page = args.page ?? 1
    const [list, summary] = await Promise.all([
      api.get<TransactionListDto>('/api/transactions', {
        ...filters,
        sort: args.sort,
        limit,
        page,
      }),
      api.get<TransactionSummaryDto>('/api/transactions/summary', filters),
    ])

    const scope = [
      args.month ? frenchMonth(args.month) : null,
      args.from ? `depuis le ${frenchDate(args.from)}` : null,
      args.to ? `jusqu'au ${frenchDate(args.to)}` : null,
      account ? `compte ${account.name}` : null,
      category
        ? `catégorie ${category.name}`
        : category === null
          ? 'sans catégorie'
          : null,
      args.kind ? SEARCH_KIND_LABELS[args.kind] : null,
      args.text ? `texte « ${args.text} »` : null,
    ].filter(Boolean)
    const pages = Math.max(1, Math.ceil(list.total / list.limit))
    const first = list.total === 0 ? 0 : (list.page - 1) * list.limit + 1
    const last = (list.page - 1) * list.limit + list.items.length
    const lines = [
      `Opérations${scope.length ? ` (${scope.join(', ')})` : ''} : ${list.total} trouvée(s)${list.total > 0 ? `, ${first} à ${last} affichées (page ${list.page}/${pages})` : ''}.`,
      `Totaux sur toutes les opérations trouvées : revenus ${euros(summary.incomeCents)}, dépenses ${euros(summary.expenseCents)}, solde ${signedEuros(summary.netCents)}.`,
    ]
    if (summary.oneOffExpenseCents !== 0 || summary.oneOffIncomeCents !== 0) {
      lines.push(
        `Dont exceptionnel : revenus ${euros(summary.oneOffIncomeCents)}, dépenses ${euros(summary.oneOffExpenseCents)}.`,
      )
    }
    if (summary.transferCount > 0) {
      lines.push(
        `${summary.transferCount} virement(s) interne(s), exclus des totaux.`,
      )
    }
    if (list.items.length > 0)
      lines.push('', ...list.items.map(transactionLine), '', THIRD_PARTY_NOTE)
    if (list.page < pages)
      lines.push('', `Page suivante : page = ${list.page + 1}.`)
    return lines.join('\n')
  },
})
