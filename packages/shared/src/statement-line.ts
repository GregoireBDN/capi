/**
 * What the owner says of a statement's line before it is added (#1833): who
 * shares it, what it repays, that it comes back, the account it goes to. The
 * web and the phone app read the same. Nothing is written before « Ajouter »,
 * which sends it all at once (`rowEdits` of the import's commit).
 */

import { EMPTY_SHARE, nameKey, partsOf, sharesOf, shareValid } from './shares'
import type { ShareDraft } from './shares'
import { followLabel } from './subscription-follow'
import { NO_REPAYMENT_CHANGE } from './transaction-draft'
import type {
  FollowCadence,
  RepaymentDraft,
  RepaymentLinkItem,
} from './transaction-draft'

/** What is said of one line, each part as the transaction editor has it. */
export interface LineEdit {
  /** Who shares it (« Partagée »). */
  share: ShareDraft
  /** How often it comes back (« Abonnement »), one of the two or neither. */
  cadence: FollowCadence | null
  termMonths: number | null
  /** What it repays: open items, or shares of the same statement. */
  repays: readonly RepaymentLinkItem[]
  /** The owner's other account it goes to or comes from. */
  counterpartAccountId: string | null
  isOneOff: boolean
}

export const NOTHING_SAID: LineEdit = {
  share: EMPTY_SHARE,
  cadence: null,
  termMonths: null,
  repays: [],
  counterpartAccountId: null,
  isOneOff: false,
}

/** What Capi thinks a line is, as the preview brings it. */
export interface LineGuess {
  repayment: {
    contactId: string
    contactName: string
    links: readonly {
      receivableId: string
      amountCents: number
      label: string
    }[]
  } | null
  subscription: FollowCadence | null
}

/** What the rules read of a line. */
export interface SaidLine {
  index: number
  lineNumber: number
  amountCents: number
}

const follows = (edit: LineEdit) =>
  edit.cadence !== null || edit.termMonths !== null

/** Whether anything is said of it. */
export const saidSomething = (edit: LineEdit): boolean =>
  edit.share.people.length > 0 ||
  follows(edit) ||
  edit.repays.length > 0 ||
  edit.counterpartAccountId !== null ||
  edit.isOneOff

/**
 * One more thing said, and what it rules out: a repayment or a move between
 * the owner's accounts is nothing else, and a payment that comes back is not
 * a one-off.
 */
export function withSaid(edit: LineEdit, change: Partial<LineEdit>): LineEdit {
  const next = { ...edit, ...change }
  if (change.repays?.length)
    return { ...NOTHING_SAID, repays: next.repays, isOneOff: next.isOneOff }
  if (change.counterpartAccountId)
    return {
      ...NOTHING_SAID,
      counterpartAccountId: next.counterpartAccountId,
      isOneOff: next.isOneOff,
    }
  if (change.share?.people.length || change.cadence || change.termMonths)
    return {
      ...next,
      repays: [],
      counterpartAccountId: null,
      isOneOff: next.isOneOff && !change.cadence && !change.termMonths,
    }
  if (change.isOneOff) return { ...next, cadence: null, termMonths: null }
  return next
}

/** What still holds once the line's category has this kind. */
export function withKind(edit: LineEdit, kind: string): LineEdit {
  if (kind === 'transfer')
    return {
      ...edit,
      share: EMPTY_SHARE,
      cadence: null,
      termMonths: null,
    }
  const moved = { ...edit, counterpartAccountId: null }
  return kind === 'expense'
    ? moved
    : { ...moved, share: EMPTY_SHARE, cadence: null, termMonths: null }
}

/** What « Oui » says of a line. */
export function guessedEdit(guess: LineGuess): LineEdit {
  const { repayment, subscription } = guess
  return repayment
    ? {
        ...NOTHING_SAID,
        repays: repayment.links.map((link) => ({
          ...link,
          contactName: repayment.contactName,
        })),
      }
    : { ...NOTHING_SAID, cadence: subscription }
}

/**
 * « Rembourse Le Petit Zinc ? », « Un remboursement à Camille ? », « Un
 * abonnement ? »: the question of a line's card.
 */
export function guessWords(
  { repayment }: LineGuess,
  amountCents: number,
): string {
  if (!repayment) return 'Un abonnement\u00A0?'
  if (amountCents < 0)
    return `Un remboursement à ${repayment.contactName}\u00A0?`
  const { links } = repayment
  return links.length === 1
    ? `Rembourse ${links[0].label}\u00A0?`
    : `Rembourse ${links.length} dépenses\u00A0?`
}

/** A word said of a line, and what draws it. */
export interface LineTag {
  kind: 'repayment' | 'subscription' | 'share' | 'transfer' | 'one-off'
  label: string
}

/** What the list says of a line, in blue under its name. */
export function lineTags(
  edit: LineEdit | undefined,
  line: { amountCents: number; categoryKind: string | undefined },
): LineTag[] {
  const said = edit ?? NOTHING_SAID
  // Money back on a purchase: filed where the purchase is.
  const refund = line.amountCents > 0 && line.categoryKind === 'expense'
  const tags: (LineTag | false)[] = [
    (said.repays.length > 0 || refund) && {
      kind: 'repayment',
      label: 'Remboursement',
    },
    said.share.people.length > 0 && { kind: 'share', label: 'Partagée' },
    follows(said) && { kind: 'subscription', label: 'Abonnement' },
    said.counterpartAccountId !== null && {
      kind: 'transfer',
      label: 'Entre mes comptes',
    },
    said.isOneOff && { kind: 'one-off', label: 'Exceptionnelle' },
  ]
  return tags.filter((tag) => tag !== false)
}

// --- Repaying, before anything is saved --------------------------------------

/** A share of the same statement has no id yet: it is named by its line. */
const lineShareId = (lineNumber: number, contactId: string) =>
  `line:${lineNumber}:${contactId}`

function lineShareOf(id: string) {
  const [prefix, line, contactId] = id.split(':')
  return prefix === 'line' ? { lineNumber: Number(line), contactId } : null
}

/** The editor's repayment draft of a line: only links, nothing saved yet. */
export const repaymentDraftOf = (edit: LineEdit): RepaymentDraft => ({
  ...NO_REPAYMENT_CHANGE,
  link: edit.repays.length > 0 ? { items: [...edit.repays] } : null,
})

/** What the API says an amount can repay (`TransferOptionsDto`). */
interface TransferOptions<TCategory> {
  direction: 'owed_to_me' | 'i_owe'
  amountCents: number
  availableCents: number
  contacts: readonly {
    id: string
    name: string
    owedCents: number
    matched: boolean
  }[]
  contactId: string | null
  items: readonly {
    id: string
    label: string
    bookingDate: string
    leftCents: number
    category: TCategory | null
  }[]
  suggestion: readonly { receivableId: string; amountCents: number }[]
}

/** A line of the statement, with what is said of it. */
export interface StatementEntry<TCategory> extends SaidLine {
  label: string
  bookingDate: string
  category: TCategory | null
  edit: LineEdit | undefined
}

/** The statement's other new lines, as a line's repayment reads them. */
export function otherEntries<
  TCategory extends { id: string },
  TRow extends SaidLine & {
    status: string
    rawLabel: string
    merchant: string | null
    bookingDate: string
  },
>(
  rows: readonly TRow[],
  line: SaidLine,
  {
    edits,
    categoryOf,
  }: {
    edits: Readonly<Record<number, LineEdit | undefined>>
    categoryOf: (row: TRow) => TCategory | null
  },
): StatementEntry<TCategory>[] {
  return rows
    .filter((row) => row.status === 'new' && row.lineNumber !== line.lineNumber)
    .map((row) => ({
      index: row.index,
      lineNumber: row.lineNumber,
      amountCents: row.amountCents,
      bookingDate: row.bookingDate,
      label: row.merchant ?? row.rawLabel,
      category: categoryOf(row),
      edit: edits[row.lineNumber],
    }))
}

/** What the people of the statement's own shares owe, by share. */
function statementShares<TCategory>(
  entries: readonly StatementEntry<TCategory>[],
) {
  return entries.flatMap(({ edit, lineNumber, amountCents, ...entry }) => {
    if (!edit || amountCents >= 0) return []
    const parts = partsOf(edit.share, -amountCents)
    return edit.share.people.flatMap(({ contactId, name }, index) => {
      const leftCents = parts[index] ?? 0
      return contactId && leftCents > 0
        ? [
            {
              contactId,
              name,
              item: {
                id: lineShareId(lineNumber, contactId),
                label: entry.label,
                bookingDate: entry.bookingDate,
                category: entry.category,
                leftCents,
              },
            },
          ]
        : []
    })
  })
}

/**
 * What a line can repay: what the API lists for its amount, with the shares
 * said on the statement's other lines, and without what those lines repay
 * already.
 */
export function lineRepaymentOptions<TCategory>(
  options: TransferOptions<TCategory>,
  others: readonly StatementEntry<TCategory>[],
) {
  const taken = new Map<string, number>()
  for (const { edit } of others)
    for (const { receivableId, amountCents } of edit?.repays ?? [])
      taken.set(receivableId, (taken.get(receivableId) ?? 0) + amountCents)
  const free = <T extends { id: string; leftCents: number }>(item: T): T => ({
    ...item,
    leftCents: item.leftCents - (taken.get(item.id) ?? 0),
  })
  const shares = (
    options.direction === 'owed_to_me' ? statementShares(others) : []
  ).map((share) => ({ ...share, item: free(share.item) }))
  const contacts = new Map(options.contacts.map((c) => [c.id, { ...c }]))
  for (const { contactId, name, item } of shares) {
    const known = contacts.get(contactId)
    if (known) known.owedCents += item.leftCents
    else
      contacts.set(contactId, {
        id: contactId,
        name,
        owedCents: item.leftCents,
        matched: false,
      })
  }
  const contactId = options.contactId ?? shares.at(0)?.contactId ?? null
  const items = [
    ...options.items.map(free),
    ...shares.filter((s) => s.contactId === contactId).map(({ item }) => item),
  ].filter(({ leftCents }) => leftCents > 0)
  const open = contactId ? contacts.get(contactId) : undefined
  if (open)
    open.owedCents = items.reduce((sum, { leftCents }) => sum + leftCents, 0)
  const left = new Map(items.map((item) => [item.id, item.leftCents]))
  const suggested = options.suggestion.every(
    (s) => (left.get(s.receivableId) ?? 0) >= s.amountCents,
  )
    ? options.suggestion
    : []
  const exact = items.find((i) => i.leftCents === options.availableCents)
  const total = suggested.reduce((sum, s) => sum + s.amountCents, 0)
  return {
    ...options,
    contacts: [...contacts.values()],
    contactId,
    items,
    suggestion:
      total !== options.availableCents && exact
        ? [{ receivableId: exact.id, amountCents: exact.leftCents }]
        : [...suggested],
    splitId: null,
    expected: [],
    advances: [],
  }
}

// --- What « Ajouter » sends --------------------------------------------------

/** The API's `ImportRowEditDto`, as the preview fills it. */
export interface RowEditBody {
  rowIndex: number
  changes?: { isOneOff?: boolean; counterpartAccountId?: string }
  shares?: { shares: ReturnType<typeof sharesOf> }
  recurringCadence?: FollowCadence
  prepaidTermMonths?: number
  repays?: { receivableId: string; amountCents: number }[]
  repaysRows?: { rowIndex: number; contactId: string; amountCents: number }[]
}

/** The shares a line repays on the statement's other lines, as they are now. */
function repaidRows(
  repays: readonly RepaymentLinkItem[],
  lines: readonly { row: SaidLine; edit: LineEdit }[],
) {
  return repays.flatMap(({ receivableId, amountCents }) => {
    const share = lineShareOf(receivableId)
    const line = lines.find(({ row }) => row.lineNumber === share?.lineNumber)
    if (!share || !line) return []
    const at = line.edit.share.people.findIndex(
      ({ contactId }) => contactId === share.contactId,
    )
    const part =
      partsOf(line.edit.share, Math.abs(line.row.amountCents))[at] ?? 0
    // Shared with someone else since, or for less.
    const cents = Math.min(amountCents, part)
    return cents > 0
      ? [
          {
            rowIndex: line.row.index,
            contactId: share.contactId,
            amountCents: cents,
          },
        ]
      : []
  })
}

function rowEdit(
  { row, edit }: { row: SaidLine; edit: LineEdit },
  lines: readonly { row: SaidLine; edit: LineEdit }[],
): RowEditBody {
  const repays = edit.repays
    .filter(({ receivableId }) => !lineShareOf(receivableId))
    .map(({ receivableId, amountCents }) => ({ receivableId, amountCents }))
  const repaysRows = repaidRows(edit.repays, lines)
  const { counterpartAccountId } = edit
  return {
    rowIndex: row.index,
    ...((edit.isOneOff || counterpartAccountId) && {
      changes: {
        ...(edit.isOneOff && { isOneOff: true }),
        ...(counterpartAccountId && { counterpartAccountId }),
      },
    }),
    ...(edit.share.people.length > 0 && {
      shares: { shares: sharesOf(edit.share, Math.abs(row.amountCents)) },
    }),
    ...(edit.cadence && { recurringCadence: edit.cadence }),
    ...(edit.termMonths && { prepaidTermMonths: edit.termMonths }),
    ...(repays.length > 0 && { repays }),
    ...(repaysRows.length > 0 && { repaysRows }),
  }
}

/** The `rowEdits` of the commit, for the lines it adds. */
export function rowEditsOf(
  rows: readonly SaidLine[],
  edits: Readonly<Record<number, LineEdit | undefined>>,
): RowEditBody[] {
  const lines = rows.flatMap((row) => {
    const edit = edits[row.lineNumber]
    return edit && saidSomething(edit) ? [{ row, edit }] : []
  })
  return lines
    .map((line) => rowEdit(line, lines))
    .filter((body) => Object.keys(body).length > 1)
}

/**
 * The category of a move to or from this account: savings and investments
 * have their own, the others are « Virement interne ».
 */
export function transferCategoryId(
  categories: readonly {
    id: string
    slug: string
    kind: string
    archivedAt: string | null
  }[],
  account: { type: string },
): string | null {
  const slug =
    account.type === 'savings'
      ? 'savings_transfer'
      : INVESTED.has(account.type)
        ? 'investment_transfer'
        : 'internal_transfer'
  const moves = categories.filter(
    ({ kind, archivedAt }) => kind === 'transfer' && archivedAt === null,
  )
  return (moves.find((c) => c.slug === slug) ?? moves.at(0))?.id ?? null
}

const INVESTED = new Set([
  'brokerage',
  'securities',
  'life_insurance',
  'employee_savings',
  'crypto',
])

// --- The line's panel ---------------------------------------------------------

/** A row of the panel under « Catégorie ». */
export interface LineChoice {
  key:
    | 'repayment'
    | 'refund'
    | 'share'
    | 'subscription'
    | 'transfer'
    | 'one-off'
  label: string
  /** What is said now, null while nothing is. */
  value: string | null
}

const names = (all: readonly string[]): string | null =>
  [...new Map(all.map((name) => [nameKey(name), name])).values()].join(', ') ||
  null

interface LineChoiceInput {
  amountCents: number
  edit: LineEdit
  /** Where it is filed now, with its kind (the line's own without one). */
  category: { name: string | null; kind: string }
  accounts: readonly { id: string; name: string }[]
  on: { repayments: boolean; subscriptions: boolean }
}

const repaid = (edit: LineEdit) =>
  names(edit.repays.map(({ contactName }) => contactName))

/** Of money in: whose repayment, or which purchase came back. */
const moneyInChoices = ({ edit, category, on }: LineChoiceInput) => [
  on.repayments && {
    key: 'repayment' as const,
    label: 'On me rembourse',
    value: repaid(edit),
  },
  {
    key: 'refund' as const,
    label: 'Achat remboursé',
    value: category.kind === 'expense' ? category.name : null,
  },
]

/** Of money out: a share and a subscription are for what is spent. */
const moneyOutChoices = ({ edit, category, on }: LineChoiceInput) => [
  on.repayments &&
    category.kind === 'expense' && {
      key: 'share' as const,
      label: 'Partagée',
      value: names(edit.share.people.map(({ name }) => name)),
    },
  on.subscriptions &&
    category.kind === 'expense' && {
      key: 'subscription' as const,
      label: 'Abonnement',
      value: follows(edit) ? followLabel(edit) : null,
    },
  on.repayments && {
    key: 'repayment' as const,
    label: 'Je rembourse quelqu’un',
    value: repaid(edit),
  },
]

/**
 * What can be said of a line, by the way its money goes. What a switched-off
 * module brings is left out.
 */
export function lineChoices(input: LineChoiceInput): LineChoice[] {
  const { edit, accounts } = input
  const out = input.amountCents < 0
  const account = accounts.find(({ id }) => id === edit.counterpartAccountId)
  const rows: (LineChoice | false)[] = [
    ...(out ? moneyOutChoices(input) : moneyInChoices(input)),
    accounts.length > 0 && {
      key: 'transfer',
      label: out ? 'Vers un autre compte' : 'Depuis un autre compte',
      value: account?.name ?? null,
    },
    {
      key: 'one-off',
      label: 'Exceptionnelle',
      value: edit.isOneOff ? 'Oui' : null,
    },
  ]
  return rows.filter((row) => row !== false)
}

/** Whether « C'est bon » can be tapped: every part of a share is an amount. */
export const lineReady = (edit: LineEdit, amountCents: number): boolean =>
  edit.share.people.length === 0 ||
  shareValid(edit.share, Math.abs(amountCents))
