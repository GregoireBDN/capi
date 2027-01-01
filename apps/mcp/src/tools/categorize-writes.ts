/**
 * categorize_transactions (#77): the category of transactions, filed by hand,
 * the other account of transfers (#530), and the payments captured on the
 * phone, taken out of « Paiements notés » (#1249).
 */
import { z } from 'zod'
import type {
  CaptureInboxLineDto,
  CategoryDto,
  TransactionDto,
  TransactionKind,
} from '../api/types.js'
import {
  capturedNotes,
  confirmCaptured,
  loadCaptured,
  MAX_CONFIRMED_LINES,
} from './captured.js'
import { KIND_LABELS, kindOfCategoryError } from './labels.js'
import { listCategories, pickCategory } from './lookup.js'
import { defineTool, ToolInputError, type ToolContext } from './tool.js'
import {
  assertCounterpartKind,
  assertLinkable,
  counterpartSchema,
  investedEffect,
  linkText,
  linkUndo,
  loadTransferLink,
  relinks,
  type TransferLink,
} from './transfer-link.js'
import {
  categoryName,
  confirmSchema,
  loadTransactions,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionIdsSchema,
  transactionRef,
  updateTransactions,
} from './write.js'

const KINDS = ['expense', 'income', 'transfer'] as const

interface CategorizeArgs {
  ids: string[]
  category?: string
  kind?: TransactionKind
  counterpart?: string
  confirm?: boolean
}

/** What the call asks for, and the rows as they are now. */
interface Plan {
  rows: TransactionDto[]
  /** No `category`: the one each row has is kept. */
  keep: boolean
  category: CategoryDto | null
  kind: TransactionKind | undefined
  link: TransferLink | null
  /** The rows waiting in « Paiements notés », by id. */
  waiting: Map<string, CaptureInboxLineDto>
  /** Those waiting leave it: a category, or no change asked at all. */
  confirms: boolean
}

async function loadPlan(
  { api }: ToolContext,
  args: CategorizeArgs,
): Promise<Plan> {
  const keep = args.category === undefined
  if (args.counterpart !== undefined) assertCounterpartKind(args.kind)
  const [categories, rows, link, captured] = await Promise.all([
    keep ? [] : listCategories(api),
    loadTransactions(api, args.ids),
    args.counterpart === undefined
      ? null
      : loadTransferLink(api, args.counterpart),
    loadCaptured(api),
  ])
  const category =
    args.category === undefined ? null : pickCategory(categories, args.category)
  if (category && args.kind && args.kind !== category.kind) {
    throw new ToolInputError(kindOfCategoryError(args.kind, category))
  }
  const ids = new Set(rows.map((t) => t.id))
  const plan: Plan = {
    rows,
    keep,
    category,
    kind: args.kind,
    link,
    waiting: new Map(
      captured.filter((line) => ids.has(line.id)).map((l) => [l.id, l]),
    ),
    confirms: category !== null || (keep && link === null),
  }
  if (plan.confirms && plan.waiting.size > MAX_CONFIRMED_LINES) {
    throw new ToolInputError(
      `Au plus ${MAX_CONFIRMED_LINES} paiements de « Paiements notés » par appel. Rien n'a été modifié.`,
    )
  }
  if (link) assertLinkable(link, rows, (t) => nextKind(plan, t))
  return plan
}

const nextKind = (plan: Plan, t: TransactionDto): TransactionKind =>
  plan.keep ? t.kind : (plan.category?.kind ?? plan.kind ?? t.kind)

const leavesInbox = (plan: Plan, t: TransactionDto) =>
  plan.confirms && plan.waiting.has(t.id)

function recategorizes(plan: Plan, t: TransactionDto): boolean {
  if (plan.keep) return false
  return (
    t.categoryId !== (plan.category?.id ?? null) ||
    nextKind(plan, t) !== t.kind ||
    (plan.category !== null && (t.needsReview || t.splits.length > 0))
  )
}

/**
 * Filed elsewhere since the preview the owner agreed to (a payment confirmed
 * on the phone meanwhile, #1249): that choice stays.
 */
function filedSince(
  plan: Plan,
  t: TransactionDto,
  previewedAt: Date | undefined,
): boolean {
  return (
    previewedAt !== undefined &&
    plan.category !== null &&
    !plan.waiting.has(t.id) &&
    t.categoryId !== null &&
    t.categoryId !== plan.category.id &&
    !t.needsReview &&
    new Date(t.updatedAt) > previewedAt
  )
}

/** « sans catégorie → Courses », with what the change brings along. */
function categoryChange(plan: Plan, t: TransactionDto): string {
  const { category } = plan
  const next = nextKind(plan, t)
  const kind =
    next !== t.kind ? `, ${KIND_LABELS[t.kind]} → ${KIND_LABELS[next]}` : ''
  const extras = [
    t.ruleId ? 'classée par une règle' : null,
    t.needsReview && category ? 'n’est plus à revoir' : null,
    t.splits.length > 0 && category
      ? `ventilation en ${t.splits.length} parts supprimée`
      : null,
    t.kind === 'transfer' && next !== 'transfer'
      ? 'attention : un virement interne deviendrait une opération comptée ; une catégorie de virement interne le garde en virement'
      : null,
  ].filter(Boolean)
  return `${categoryName(t)} → ${category?.name ?? 'sans catégorie'}${kind}${extras.length > 0 ? ` (${extras.join(', ')})` : ''}`
}

/** What happens to a captured payment: it leaves the inbox, or stays in it. */
function inboxChange(plan: Plan, t: TransactionDto): string[] {
  const line = plan.waiting.get(t.id)
  if (!line) return []
  if (!plan.confirms) return ['reste dans « Paiements notés »']
  const filed = plan.category
    ? `classé ${plan.category.name}`
    : t.category
      ? `gardé dans ${t.category.name}`
      : 'gardé sans catégorie (reste à revoir)'
  return [`sort de « Paiements notés », ${filed}`, ...capturedNotes(line)]
}

function changeLine(plan: Plan, t: TransactionDto): string {
  const { link } = plan
  const parts = [
    ...inboxChange(plan, t),
    ...(recategorizes(plan, t) ? [categoryChange(plan, t)] : []),
    ...(link && relinks(link, t) ? [linkText(link, t)] : []),
  ]
  return `- ${transactionRef(t)} : ${parts.join(' · ')}`
}

/** « Déjà … » for the rows with nothing to change. */
function stateText({ link, keep, category }: Plan): string {
  if (keep)
    return link
      ? `liée(s) à ${link.account.name}`
      : 'hors de « Paiements notés »'
  return category ? `dans ${category.name}` : 'sans catégorie'
}

/**
 * Writes the changes. A captured payment goes through its own route; it is
 * updated first when the change is more than its category (a link, a split
 * to undo, a share to check). Returns the ids that had left the inbox.
 */
async function apply(
  { api }: ToolContext,
  plan: Plan,
  changing: TransactionDto[],
): Promise<Set<string>> {
  const { link, category, keep, kind } = plan
  const more = (t: TransactionDto) =>
    relinks(link, t) ||
    (!keep && t.splits.length + t.shares.length + t.repayments.length > 0)
  // One request for all of them: the category (with its kind) and the link.
  await updateTransactions(
    api,
    changing.filter((t) => !leavesInbox(plan, t) || more(t)).map((t) => t.id),
    {
      ...(keep ? {} : { categoryId: category?.id ?? null }),
      ...(!keep && !category && kind ? { kind } : {}),
      ...(link ? { counterpartAccountId: link.account.id } : {}),
    },
  )
  return confirmCaptured(
    api,
    changing.filter((t) => leavesInbox(plan, t)).map((t) => t.id),
    category?.id,
  )
}

/**
 * Back to each previous category (and the kind of those without one: a
 * category brings its own), grouped.
 */
function undoLines(plan: Plan, changed: TransactionDto[]): string[] {
  const { link } = plan
  const refiled = changed.filter((t) => recategorizes(plan, t))
  const groups = new Map<string, TransactionDto[]>()
  for (const t of refiled) {
    const key = t.category ? `${t.category.slug}|` : `uncategorized|${t.kind}`
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  const undo = [
    ...[...groups.entries()].map(([key, items]) => {
      const [slug, kind] = key.split('|')
      return `- categorize_transactions ids ${JSON.stringify(items.map((t) => t.id))}, category "${slug}"${kind ? `, kind "${kind}"` : ''}`
    }),
    ...(link
      ? linkUndo(
          link,
          changed.filter((t) => relinks(link, t)),
        )
      : []),
  ]
  return [
    ...(undo.length > 0
      ? ['Pour annuler (avec confirm: true) :', ...undo]
      : []),
    ...(refiled.some((t) => t.ruleId || t.splits.length > 0)
      ? [
          "Les catégories posées par une règle reviennent alors classées à la main ; une ventilation supprimée se refait dans l'application.",
        ]
      : []),
    ...(changed.some((t) => leavesInbox(plan, t))
      ? [
          "Un paiement sorti de « Paiements notés » n'y revient pas ; s'il est faux, il se supprime dans l'application.",
        ]
      : []),
  ]
}

/** The rows by what the call does to them. */
function sortRows(plan: Plan, previewedAt: Date | undefined) {
  const filed = plan.rows.filter((t) => filedSince(plan, t, previewedAt))
  const changing = plan.rows.filter(
    (t) =>
      !filed.includes(t) &&
      (leavesInbox(plan, t) || recategorizes(plan, t) || relinks(plan.link, t)),
  )
  const unchanged = plan.rows.filter(
    (t) => !filed.includes(t) && !changing.includes(t),
  )
  return { filed, changing, unchanged }
}

const goneLines = (rows: TransactionDto[]) =>
  rows.map(
    (t) =>
      `- ${transactionRef(t)} : traitée ailleurs depuis l’aperçu, laissée telle quelle`,
  )

async function run(
  context: ToolContext,
  args: CategorizeArgs,
): Promise<string> {
  const keep = args.category === undefined
  if (keep && args.kind) throw new ToolInputError(NOTHING_ASKED)
  const plan = await loadPlan(context, args)
  const { link } = plan
  const { filed, changing, unchanged } = sortRows(plan, context.previewedAt)
  const confirmed = args.confirm === true
  if (keep && !link && changing.length === 0 && !confirmed) {
    throw new ToolInputError(NOTHING_ASKED)
  }
  const state = stateText(plan)
  if (changing.length === 0) {
    return [
      filed.length > 0
        ? "Rien n'a été modifié."
        : `Rien à modifier : ${unchanged.length === 1 ? "l'opération est" : `les ${unchanged.length} opérations sont`} déjà ${state}.`,
      ...goneLines(filed),
    ].join('\n')
  }
  const linkEffect = (rows: TransactionDto[]) => [
    ...(unchanged.length > 0
      ? [`Déjà ${state}, rien à faire : ${unchanged.length} opération(s).`]
      : []),
    ...(link
      ? investedEffect(
          link,
          rows.filter((t) => relinks(link, t)),
        )
      : []),
  ]
  if (!confirmed) {
    return [
      PREVIEW_HEADER,
      `${changing.length} opération(s) changeraient :`,
      ...changing.map((t) => changeLine(plan, t)),
      ...linkEffect(changing),
      '',
      PREVIEW_FOOTER,
    ].join('\n')
  }
  const gone = await apply(context, plan, changing)
  const changed = changing.filter((t) => !gone.has(t.id))
  return [
    `${changed.length} opération(s) modifiée(s) :`,
    ...changed.map((t) => changeLine(plan, t)),
    ...goneLines([...filed, ...changing.filter((t) => gone.has(t.id))]),
    ...linkEffect(changed),
    '',
    ...undoLines(plan, changed),
  ].join('\n')
}

const NOTHING_ASKED =
  'Précisez une catégorie (category), ou counterpart seul pour lier des virements ; sans les deux, seuls ceux de « Paiements notés » (review_queue) se gardent tels quels. Rien n’a été modifié.'

export const categorizeTransactionsTool = defineTool({
  name: 'categorize_transactions',
  title: 'Catégoriser des opérations',
  description:
    'Set the category of transactions (by id), filed by hand so rules never overwrite it; they leave the review queue and « Paiements notés », and take its kind. "uncategorized" removes it; a whole category ends a split. counterpart links transfers.',
  write: { idempotent: true },
  inputSchema: {
    ids: transactionIdsSchema,
    category: z
      .string()
      .max(100)
      .optional()
      .describe(
        'Category name or slug, or "uncategorized". Omit to keep it (« Paiements notés », counterpart).',
      ),
    kind: z
      .enum(KINDS)
      .optional()
      .describe(
        'Only with "uncategorized": the kind left, e.g. transfer. Default: kept.',
      ),
    counterpart: counterpartSchema,
    confirm: confirmSchema,
  },
  run,
})
