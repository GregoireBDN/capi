import { z } from 'zod'
import type {
  CategoryDto,
  CreateManualTransactionDto,
  TransactionDto,
  TransactionKind,
  TransactionListDto,
  UpdateManualTransactionDto,
} from '../api/types.js'
import {
  centsToText,
  frenchDate,
  parisToday,
  signedEuros,
  thirdParty,
} from '../format.js'
import { KIND_LABELS, kindOfCategoryError } from './labels.js'
import {
  DATE_PATTERN,
  listAccounts,
  listCategories,
  pickAccount,
  pickCategory,
  UUID_PATTERN,
} from './lookup.js'
import { defineTool, ToolInputError, type ToolContext } from './tool.js'
import {
  accountOf,
  categoryName,
  confirmSchema,
  loadTransactions,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionRef,
} from './write.js'
import {
  checkManualAccount,
  checkPastDate,
  defaultAccount,
  parseAmount,
} from './manual-entry.js'

export { markOneOffTool, setTransactionNoteTool } from './transaction-flags.js'

const LABEL_MAX = 255
const NOTE_MAX = 2000
const KINDS = ['expense', 'income', 'transfer'] as const

/** Same day, same signed amount, same account (`except` left out). */
async function sameDayDuplicates(
  api: ToolContext['api'],
  entry: { accountId: string; date: string; cents: number; except?: string },
): Promise<TransactionDto[]> {
  const sameDay = await api.get<TransactionListDto>('/api/transactions', {
    accountId: entry.accountId,
    from: entry.date,
    to: entry.date,
    limit: 100,
  })
  return sameDay.items.filter(
    (t) => t.amountCents === entry.cents && t.id !== entry.except,
  )
}

const duplicateLine = (t: TransactionDto) =>
  `- ${transactionRef(t)}${t.manual ? ' [saisie manuelle]' : ' [importée]'}`

const EDIT_ONLY_FIELDS = ['category', 'kind', 'note'] as const

/**
 * `add_transaction` with an `id` (#536): changes the amount, day, label or
 * account of a transaction entered by hand. An imported row is refused before
 * any write (bank values never change, #398).
 */
async function editManualTransaction(
  { api, now }: ToolContext,
  args: {
    id: string
    amount?: string
    date?: string
    label?: string
    account?: string
    allowDuplicate?: boolean
    confirm?: boolean
  } & Partial<Record<(typeof EDIT_ONLY_FIELDS)[number], unknown>>,
): Promise<string> {
  const other = EDIT_ONLY_FIELDS.filter((f) => args[f] !== undefined)
  if (other.length > 0) {
    throw new ToolInputError(
      `Avec id, add_transaction corrige le montant, la date, le libellé ou le compte seulement (pas ${other.join(', ')}) : utilisez categorize_transactions ou set_transaction_note. Rien n'a été modifié.`,
    )
  }
  const [t] = await loadTransactions(api, [args.id])
  if (!t) throw new ToolInputError('Opération introuvable.')
  if (!t.manual) {
    throw new ToolInputError(
      `${transactionRef(t)} vient d'un import : les montants, dates et libellés de la banque ne se modifient pas. Rien n'a été modifié ; seule une opération saisie à la main se corrige.`,
    )
  }
  const parsed = args.amount === undefined ? null : parseAmount(args.amount)
  const direction = parsed?.sign
    ? parsed.sign === '-'
      ? 'out'
      : 'in'
    : t.amountCents > 0
      ? 'in'
      : 'out'
  const cents = parsed
    ? direction === 'out'
      ? -parsed.cents
      : parsed.cents
    : t.amountCents
  if (cents !== t.amountCents && t.splits.length > 0) {
    throw new ToolInputError(
      `${transactionRef(t)} est ventilée : retirez la ventilation dans l'application avant d'en changer le montant. Rien n'a été modifié.`,
    )
  }
  const date =
    args.date === undefined
      ? t.bookingDate
      : checkPastDate(args.date, parisToday(now()))
  const label = args.label ?? t.rawLabel
  const accounts =
    args.account === undefined && !t.accountId ? [] : await listAccounts(api)
  const currentAccount = accounts.find((a) => a.id === t.accountId)
  const account = args.account
    ? checkManualAccount(pickAccount(accounts, args.account))
    : currentAccount
  if (!account) {
    throw new ToolInputError(
      `${transactionRef(t)} n'a pas de compte (payée par quelqu'un d'autre) : corrigez-la dans l'application. Rien n'a été modifié.`,
    )
  }

  const changes = [
    cents !== t.amountCents
      ? `- Montant : ${signedEuros(t.amountCents)} → ${signedEuros(cents)}`
      : null,
    date !== t.bookingDate
      ? `- Date : ${frenchDate(t.bookingDate)} → ${frenchDate(date)}`
      : null,
    label !== t.rawLabel
      ? `- Libellé : ${thirdParty(t.rawLabel)} → ${thirdParty(label)}`
      : null,
    account.id !== t.accountId
      ? `- Compte : ${accountOf(t)} → ${account.name}`
      : null,
  ].filter((line): line is string => line !== null)
  if (changes.length === 0) {
    return `Rien à modifier : ${transactionRef(t)} a déjà ces valeurs.`
  }

  const moves =
    cents !== t.amountCents ||
    date !== t.bookingDate ||
    account.id !== t.accountId
  const duplicates = moves
    ? await sameDayDuplicates(api, {
        accountId: account.id,
        date,
        cents,
        except: t.id,
      })
    : []
  const lines = [
    `Opération saisie à la main ${transactionRef(t)} :`,
    ...changes,
  ]

  if (args.confirm !== true) {
    return [
      PREVIEW_HEADER,
      ...lines,
      ...(duplicates.length > 0
        ? [
            '',
            `Attention : ${duplicates.length} autre(s) opération(s) du même montant ce jour-là sur ce compte. Si c'est la même, ne corrigez pas celle-ci ; sinon il faudra allowDuplicate: true.`,
            ...duplicates.map(duplicateLine),
          ]
        : []),
      '',
      PREVIEW_FOOTER,
    ].join('\n')
  }
  if (duplicates.length > 0 && args.allowDuplicate !== true) {
    return [
      "Rien n'a été modifié : une autre opération du même montant existe déjà ce jour-là sur ce compte :",
      ...duplicates.map(duplicateLine),
      "Si le propriétaire confirme qu'il s'agit d'une autre opération, rappelez avec allowDuplicate: true.",
    ].join('\n')
  }

  const body = {
    ...(cents !== t.amountCents
      ? { amountCents: Math.abs(cents), direction }
      : {}),
    ...(date !== t.bookingDate ? { bookingDate: date } : {}),
    ...(label !== t.rawLabel ? { label } : {}),
    ...(account.id !== t.accountId ? { accountId: account.id } : {}),
  } satisfies UpdateManualTransactionDto
  const updated = await api.send<TransactionDto>(
    'PATCH',
    `/api/transactions/manual/${t.id}`,
    body,
  )
  const undo = [
    `id "${t.id}"`,
    cents !== t.amountCents
      ? `amount "${t.amountCents < 0 ? '-' : '+'}${centsToText(Math.abs(t.amountCents))}"`
      : null,
    date !== t.bookingDate ? `date "${t.bookingDate}"` : null,
    label !== t.rawLabel ? `label ${JSON.stringify(t.rawLabel)}` : null,
    account.id !== t.accountId && currentAccount
      ? `account ${JSON.stringify(currentAccount.name)}`
      : null,
  ].filter(Boolean)
  return [
    'Opération corrigée :',
    ...changes,
    `- Maintenant : ${transactionRef(updated)}`,
    '',
    `Pour annuler : add_transaction ${undo.join(', ')}, confirm: true.`,
  ].join('\n')
}

export const addTransactionTool = defineTool({
  name: 'add_transaction',
  title: 'Ajouter une opération',
  description:
    'Enter a transaction by hand (expense, income or transfer); its bank row replaces it on import, keeping category and note. Same day and amount: blocked unless allowDuplicate. With id: fixes a manual one.',
  write: { idempotent: true },
  inputSchema: {
    id: z
      .string()
      .regex(UUID_PATTERN)
      .optional()
      .describe(
        'Manual transaction to fix: only amount, date, label, account change.',
      ),
    amount: z
      .string()
      .max(20)
      .optional()
      .describe(
        'Euros as text, e.g. "12,50"; required without id. Unsigned: out, except income. "-" forces out, "+" in (a refund).',
      ),
    kind: z
      .enum(KINDS)
      .optional()
      .describe(
        "Only without a category (else the category's kind); default expense. transfer = move between own accounts.",
      ),
    category: z
      .string()
      .max(100)
      .optional()
      .describe(
        'Category name or slug (list_categories). Without one: review queue, label needed.',
      ),
    date: z
      .string()
      .regex(DATE_PATTERN)
      .optional()
      .describe('YYYY-MM-DD, never ahead. Default: today.'),
    label: z
      .string()
      .trim()
      .min(1)
      .max(LABEL_MAX)
      .optional()
      .describe('Label, e.g. "Boulangerie". Default: the category name'),
    account: z
      .string()
      .max(100)
      .optional()
      .describe('Default: the main checking account.'),
    note: z.string().trim().max(NOTE_MAX).optional().describe('Free note.'),
    allowDuplicate: z
      .boolean()
      .optional()
      .describe('true only once the owner said it is another one.'),
    confirm: confirmSchema,
  },
  async run(context, args) {
    const { api, now } = context
    if (args.id !== undefined) {
      return editManualTransaction(context, { ...args, id: args.id })
    }
    if (args.amount === undefined) {
      throw new ToolInputError('Précisez un montant (amount).')
    }
    const parsed = parseAmount(args.amount)
    const today = parisToday(now())
    const date = checkPastDate(args.date ?? today, today)
    const [accounts, categories] = await Promise.all([
      listAccounts(api),
      args.category ? listCategories(api) : Promise.resolve([]),
    ])
    const category: CategoryDto | null = args.category
      ? pickCategory(categories, args.category)
      : null
    const label = args.label ?? category?.name
    if (!label) {
      throw new ToolInputError('Précisez un libellé (label) ou une catégorie.')
    }
    const account = checkManualAccount(
      args.account
        ? pickAccount(accounts, args.account)
        : defaultAccount(accounts),
    )
    if (category && args.kind && args.kind !== category.kind) {
      throw new ToolInputError(kindOfCategoryError(args.kind, category))
    }
    const kind: TransactionKind = category?.kind ?? args.kind ?? 'expense'
    const direction =
      parsed.sign === '-'
        ? 'out'
        : parsed.sign === '+'
          ? 'in'
          : kind === 'income'
            ? 'in'
            : 'out'
    const signedCents = direction === 'out' ? -parsed.cents : parsed.cents

    const duplicates = await sameDayDuplicates(api, {
      accountId: account.id,
      date,
      cents: signedCents,
    })

    const summary = [
      `- ${frenchDate(date)} · ${signedEuros(signedCents)} · ${label}`,
      `- Compte : ${account.name}`,
      `- Type : ${KIND_LABELS[kind]}${kind === 'transfer' ? ' (jamais compté comme revenu ou dépense)' : ''}`,
      `- Catégorie : ${category ? category.name : 'aucune (à revoir dans Opérations)'}`,
      args.note ? `- Note : ${args.note}` : null,
    ].filter((line): line is string => line !== null)
    const duplicateLines = duplicates.map(duplicateLine)

    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        'Opération qui serait ajoutée (saisie manuelle) :',
        ...summary,
        ...(duplicates.length > 0
          ? [
              '',
              `Attention : ${duplicates.length} opération(s) du même montant ce jour-là sur ce compte. Si c'est la même, ne l'ajoutez pas ; sinon il faudra allowDuplicate: true.`,
              ...duplicateLines,
            ]
          : []),
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }

    if (duplicates.length > 0 && args.allowDuplicate !== true) {
      return [
        "Rien n'a été ajouté : une opération du même montant existe déjà ce jour-là sur ce compte (peut-être un envoi déjà fait) :",
        ...duplicateLines,
        "Si le propriétaire confirme qu'il s'agit d'une autre opération, rappelez avec allowDuplicate: true.",
      ].join('\n')
    }

    const body = {
      amountCents: parsed.cents,
      direction,
      kind,
      categoryId: category?.id ?? null,
      bookingDate: date,
      label,
      accountId: account.id,
      isOneOff: false,
      note: args.note || null,
    } satisfies CreateManualTransactionDto
    const created = await api.send<TransactionDto>(
      'POST',
      '/api/transactions/manual',
      body,
    )
    return [
      'Opération ajoutée :',
      `- ${transactionRef(created)} · ${categoryName(created)}${created.needsReview ? ' [à revoir]' : ''}`,
      "Pour annuler : supprimez-la dans l'application (Opérations, filtre « saisies manuelles ») ; aucun outil MCP ne supprime. L'import du relevé bancaire la remplacera par la ligne de la banque correspondante.",
    ].join('\n')
  },
})
