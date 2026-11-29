import { z } from 'zod'
import type {
  AccountDto,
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
  parseEuros,
  signedEuros,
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
  confirmSchema,
  loadTransactions,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionIdsSchema,
  transactionRef,
  updateTransactions,
} from './write.js'
import {
  assertCounterpartKind,
  assertLinkable,
  counterpartSchema,
  investedEffect,
  linkText,
  linkUndo,
  loadTransferLink,
  relinks,
} from './transfer-link.js'

const LABEL_MAX = 255
const NOTE_MAX = 2000
const MANUAL_AMOUNT_MAX_CENTS = 100_000_000
const KINDS = ['expense', 'income', 'transfer'] as const

function categoryName(t: Pick<TransactionDto, 'category'>): string {
  return t.category ? t.category.name : 'sans catégorie'
}

/** The account the API picks when none is given: the oldest open checking one. */
function defaultAccount(accounts: AccountDto[]): AccountDto {
  const account = accounts
    .filter((a) => a.type === 'checking' && !a.archivedAt)
    .sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    )[0]
  if (!account) {
    throw new ToolInputError(
      'Aucun compte courant ouvert : précisez le compte (account).',
    )
  }
  return account
}

function parseAmount(amount: string) {
  const parsed = parseEuros(amount)
  if (!parsed || parsed.cents < 1 || parsed.cents > MANUAL_AMOUNT_MAX_CENTS) {
    throw new ToolInputError(
      `Montant « ${amount} » invalide : un montant en euros, au plus deux décimales (ex. 12,50), entre 0,01 € et 1 000 000 €.`,
    )
  }
  return parsed
}

function checkPastDate(date: string, today: string): string {
  if (date > today) {
    throw new ToolInputError(
      `Le ${frenchDate(date)} est dans le futur : une opération saisie à la main a une date passée ou aujourd'hui.`,
    )
  }
  return date
}

/** Manual transactions go on open checking, savings or meal-voucher accounts. */
function checkManualAccount(account: AccountDto): AccountDto {
  if (
    account.archivedAt ||
    (account.type !== 'checking' &&
      account.type !== 'savings' &&
      account.type !== 'meal_voucher')
  ) {
    throw new ToolInputError(
      `« ${account.name} » n'est pas un compte courant, d'épargne ou de titres-restaurant ouvert : les opérations saisies à la main vont sur ces comptes.`,
    )
  }
  return account
}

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
    label !== t.rawLabel ? `- Libellé : ${t.rawLabel} → ${label}` : null,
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
    'Enter a transaction by hand (expense, income or internal transfer), e.g. "12,50 € at the bakery yesterday"; the bank row replaces it on import, keeping its category and note. A same-day same-amount transaction blocks it unless allowDuplicate. With id: fixes a manual one (one-off: mark_one_off).',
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
        'Euros as text, e.g. "12,50"; required without id. Unsigned: out, except income (with id: unchanged). "-" forces out, "+" in (e.g. "+20", a refund filed as an expense).',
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
      .describe(
        'Day YYYY-MM-DD, never in the future. Default: today (Europe/Paris).',
      ),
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
      .describe(
        'Open checking, savings or meal-voucher account name. Default: the main checking account.',
      ),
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

export const categorizeTransactionsTool = defineTool({
  name: 'categorize_transactions',
  title: 'Catégoriser des opérations',
  description:
    'Set the category of transactions (by id), filed by hand so rules never overwrite it; they leave the review queue and take the category\'s kind (to change a kind, choose a category of that kind). "uncategorized" removes the category. A category for the whole transaction ends a split. counterpart links transfers to the other account.',
  write: { idempotent: true },
  inputSchema: {
    ids: transactionIdsSchema,
    category: z
      .string()
      .max(100)
      .optional()
      .describe(
        'Category name or slug (see list_categories), or "uncategorized". Omit to keep it (with counterpart).',
      ),
    kind: z
      .enum(KINDS)
      .optional()
      .describe(
        'Only with category "uncategorized": the kind left without a category, e.g. transfer for a move between own accounts. Default: kept.',
      ),
    counterpart: counterpartSchema,
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const keep = args.category === undefined
    if (keep && (args.counterpart === undefined || args.kind)) {
      throw new ToolInputError(
        'Précisez une catégorie (category), ou counterpart seul pour lier des virements. Rien n’a été modifié.',
      )
    }
    if (args.counterpart !== undefined) assertCounterpartKind(args.kind)
    const [categories, transactions, link] = await Promise.all([
      keep ? [] : listCategories(api),
      loadTransactions(api, args.ids),
      args.counterpart === undefined
        ? null
        : loadTransferLink(api, args.counterpart),
    ])
    const category =
      args.category === undefined
        ? null
        : pickCategory(categories, args.category)
    if (category && args.kind && args.kind !== category.kind) {
      throw new ToolInputError(kindOfCategoryError(args.kind, category))
    }
    const target = category ? category.name : 'sans catégorie'
    const nextKind = (t: TransactionDto): TransactionKind =>
      keep ? t.kind : (category?.kind ?? args.kind ?? t.kind)
    if (link) assertLinkable(link, transactions, nextKind)
    const recategorizes = (t: TransactionDto) =>
      !keep &&
      (t.categoryId !== (category?.id ?? null) ||
        nextKind(t) !== t.kind ||
        (category !== null && t.needsReview) ||
        (category !== null && t.splits.length > 0))
    const changing = transactions.filter(
      (t) => recategorizes(t) || relinks(link, t),
    )
    const linking = changing.filter((t) => relinks(link, t))
    const unchanged = transactions.filter((t) => !changing.includes(t))

    const changeLine = (t: TransactionDto) => {
      const kind =
        nextKind(t) !== t.kind
          ? `, ${KIND_LABELS[t.kind]} → ${KIND_LABELS[nextKind(t)]}`
          : ''
      const extras = [
        t.ruleId ? 'classée par une règle' : null,
        t.needsReview && category ? 'n’est plus à revoir' : null,
        t.splits.length > 0 && category
          ? `ventilation en ${t.splits.length} parts supprimée`
          : null,
        t.kind === 'transfer' && nextKind(t) !== 'transfer'
          ? 'attention : un virement interne deviendrait une opération comptée ; une catégorie de virement interne le garde en virement'
          : null,
      ].filter(Boolean)
      const parts = [
        recategorizes(t)
          ? `${categoryName(t)} → ${target}${kind}${extras.length ? ` (${extras.join(', ')})` : ''}`
          : null,
        link && relinks(link, t) ? linkText(link, t) : null,
      ].filter(Boolean)
      return `- ${transactionRef(t)} : ${parts.join(' · ')}`
    }
    const state = keep
      ? `liée(s) à ${link?.account.name}`
      : category
        ? `dans ${target}`
        : 'sans catégorie'
    const unchangedLines =
      unchanged.length > 0
        ? [`Déjà ${state}, rien à faire : ${unchanged.length} opération(s).`]
        : []
    const effect = link ? investedEffect(link, linking) : []

    if (changing.length === 0) {
      return `Rien à modifier : ${unchanged.length === 1 ? "l'opération est" : `les ${unchanged.length} opérations sont`} déjà ${state}.`
    }
    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        `${changing.length} opération(s) changeraient :`,
        ...changing.map(changeLine),
        ...unchangedLines,
        ...effect,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }

    // One request for all of them: the category (with its kind) and the link.
    await updateTransactions(
      api,
      changing.map((t) => t.id),
      {
        ...(keep ? {} : { categoryId: category?.id ?? null }),
        ...(!keep && !category && args.kind ? { kind: args.kind } : {}),
        ...(link ? { counterpartAccountId: link.account.id } : {}),
      },
    )

    // Undo: back to each previous category (and the kind of those without
    // one: a category brings its own), grouped.
    const groups = new Map<string, TransactionDto[]>()
    for (const t of changing.filter(recategorizes)) {
      const key = t.category ? `${t.category.slug}|` : `uncategorized|${t.kind}`
      groups.set(key, [...(groups.get(key) ?? []), t])
    }
    const undo = [...groups.entries()].map(([key, items]) => {
      const [slug, kind] = key.split('|')
      return `- categorize_transactions ids ${JSON.stringify(items.map((t) => t.id))}, category "${slug}"${kind ? `, kind "${kind}"` : ''}`
    })
    const ruleOrSplit = changing
      .filter(recategorizes)
      .some((t) => t.ruleId || t.splits.length > 0)
    return [
      `${changing.length} opération(s) modifiée(s) :`,
      ...changing.map(changeLine),
      ...unchangedLines,
      ...effect,
      '',
      'Pour annuler (avec confirm: true) :',
      ...undo,
      ...(link ? linkUndo(link, linking) : []),
      ...(ruleOrSplit
        ? [
            "Les catégories posées par une règle reviennent alors classées à la main ; une ventilation supprimée se refait dans l'application.",
          ]
        : []),
    ].join('\n')
  },
})

export const markOneOffTool = defineTool({
  name: 'mark_one_off',
  title: 'Marquer comme exceptionnel',
  description:
    'Mark one or several transactions (by id) as one-off (exceptional, left out of averages and recurring detection), or back to regular with oneOff: false. Without confirm: preview; with confirm: true applies only to those not already in that state.',
  write: { idempotent: true },
  inputSchema: {
    ids: transactionIdsSchema,
    oneOff: z
      .boolean()
      .optional()
      .describe('Default true. false = back to a regular transaction.'),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const value = args.oneOff ?? true
    const transactions = await loadTransactions(api, args.ids)
    const changing = transactions.filter((t) => t.isOneOff !== value)
    const state = value ? 'exceptionnelle(s)' : 'régulière(s)'
    const skipped = transactions.length - changing.length
    const skippedLine =
      skipped > 0 ? [`Déjà ${state}, rien à faire : ${skipped}.`] : []
    if (changing.length === 0) {
      return `Rien à modifier : déjà ${state}.`
    }
    const lines = changing.map((t) => `- ${transactionRef(t)}`)
    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        `${changing.length} opération(s) deviendraient ${state} :`,
        ...lines,
        ...skippedLine,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }
    const ids = changing.map((t) => t.id)
    await updateTransactions(api, ids, { isOneOff: value })
    return [
      `${changing.length} opération(s) maintenant ${state} :`,
      ...lines,
      ...skippedLine,
      '',
      `Pour annuler : mark_one_off ids ${JSON.stringify(ids)}, oneOff ${!value}, confirm: true.`,
    ].join('\n')
  },
})

export const setTransactionNoteTool = defineTool({
  name: 'set_transaction_note',
  title: 'Annoter une opération',
  description:
    'Set (replace) the note of one transaction, or clear it with an empty note. Without confirm: preview of the current and the new note; with confirm: true applies it (nothing is done when the note is already that text).',
  write: { idempotent: true },
  inputSchema: {
    id: z
      .string()
      .regex(UUID_PATTERN)
      .describe('Transaction id (from search_transactions or review_queue).'),
    note: z
      .string()
      .trim()
      .max(NOTE_MAX)
      .describe('New note (replaces the current one); "" clears it.'),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const [t] = await loadTransactions(api, [args.id])
    if (!t) throw new ToolInputError('Opération introuvable.')
    const next = args.note || null
    const current = t.note ?? null
    const show = (note: string | null) => (note ? `« ${note} »` : '(aucune)')
    if (current === next) {
      return `Rien à modifier : la note de ${transactionRef(t)} est déjà ${show(current)}.`
    }
    const lines = [
      `- ${transactionRef(t)}`,
      `- Note actuelle : ${show(current)}`,
      `- Nouvelle note : ${show(next)}`,
    ]
    if (args.confirm !== true) {
      return [PREVIEW_HEADER, ...lines, '', PREVIEW_FOOTER].join('\n')
    }
    await api.send('PATCH', `/api/transactions/${t.id}`, { note: next ?? '' })
    return [
      'Note modifiée :',
      ...lines,
      '',
      `Pour annuler : set_transaction_note id "${t.id}", note ${JSON.stringify(current ?? '')}, confirm: true.`,
    ].join('\n')
  },
})
