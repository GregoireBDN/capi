import { centsToInput, parseEurosToCents } from './amounts'
import type { RepaymentDraft } from './transaction-draft'

/**
 * « Je rembourse » / « On me rembourse » (#359, #1261): what a transfer can
 * pay of one person's items, what is ticked on opening, and the editor's
 * draft the ticks make. The web and the phone app read the same.
 */

/** A shared charge still to come (#1038), as the transfer's options list it. */
interface Charge<TIcon> {
  recurringItemId: string
  month: string
  name: string
  contactName: string
  date: string
  expectedCents: number
  receivedCents: number
  categoryIcon: TIcon | null
  categoryColor: string | null
}

/** What the rules read of the transfer as saved. */
interface Transfer {
  repayments: readonly {
    id: string
    receivableId: string
    amountCents: number
  }[]
}

/** What the rules read of what the transfer can repay. */
interface Options<TIcon> {
  splitId: string | null
  contactId: string | null
  contacts: readonly { id: string; name: string }[]
  availableCents: number
  items: readonly {
    id: string
    label: string
    bookingDate: string
    leftCents: number
    category: { icon: TIcon | null; color: string | null } | null
  }[]
  suggestion: readonly { receivableId: string; amountCents: number }[]
  expected: readonly Charge<TIcon>[]
  advances: readonly { id: string; amountCents: number }[]
}

/** The transfer as saved, what it can repay, and the editor's draft. */
export interface Repayment<TIcon = string> {
  item: Transfer
  options: Options<TIcon>
  draft: RepaymentDraft
}

/** One thing the transfer can pay: an open share, or a charge to come. */
export interface RepaymentLine<TIcon = string> {
  key: string
  label: string
  date: string
  /** The most it can take. */
  leftCents: number
  icon: TIcon | undefined
  color: string | null | undefined
  /** A shared charge still to come (#1038): paid whole, never in part. */
  charge: Charge<TIcon> | null
}

/** What is ticked, and the amount typed on a line paid in part. */
export interface RepaymentTicks {
  checked: ReadonlySet<string>
  texts: Readonly<Record<string, string>>
}

const sumCents = (items: readonly { amountCents: number }[]) =>
  items.reduce((sum, item) => sum + item.amountCents, 0)

const chargeKey = (charge: { recurringItemId: string; month: string }) =>
  `${charge.recurringItemId}:${charge.month}`

/** This person's lines: their open items (oldest first), then what is to come. */
export function repaymentLines<TIcon>({
  item,
  options,
  draft,
}: Repayment<TIcon>): RepaymentLine<TIcon>[] {
  const unlinked = item.repayments.filter((r) => draft.unlink.includes(r.id))
  return [
    ...options.items.map((entry) => ({
      key: entry.id,
      label: entry.label,
      date: entry.bookingDate,
      // What « Retirer » gives back can be linked again.
      leftCents:
        entry.leftCents +
        sumCents(unlinked.filter((r) => r.receivableId === entry.id)),
      icon: entry.category?.icon ?? undefined,
      color: entry.category?.color,
      charge: null,
    })),
    ...options.expected.map((charge) => ({
      key: chargeKey(charge),
      label: charge.name,
      date: charge.date,
      leftCents: charge.expectedCents - charge.receivedCents,
      icon: charge.categoryIcon ?? undefined,
      color: charge.categoryColor,
      charge,
    })),
  ]
}

/** What the draft links that is not on this person's list: kept as it is. */
export function linkedElsewhere(
  draft: RepaymentDraft,
  lines: readonly RepaymentLine<unknown>[],
) {
  const shown = new Set(lines.map((line) => line.key))
  return {
    links: (draft.link?.items ?? []).filter((i) => !shown.has(i.receivableId)),
    charges: (draft.advance?.items ?? []).filter(
      (i) => !shown.has(chargeKey(i)),
    ),
  }
}

/** What of the transfer this person's lines can take. */
export function repaymentRoom(
  { item, options, draft }: Repayment<unknown>,
  lines: readonly RepaymentLine<unknown>[],
): number {
  const elsewhere = linkedElsewhere(draft, lines)
  return (
    options.availableCents +
    sumCents(item.repayments.filter((r) => draft.unlink.includes(r.id))) +
    sumCents(
      options.advances.filter((a) => draft.unlinkAdvances.includes(a.id)),
    ) -
    sumCents(elsewhere.links) -
    sumCents(elsewhere.charges)
  )
}

/**
 * What is ticked on opening: this person's lines already in the draft, else
 * the suggestion, else (nothing open) their charges to come when they all
 * fit in the transfer.
 */
export function firstTicks(
  { options, draft }: Omit<Repayment<unknown>, 'item'>,
  lines: readonly RepaymentLine<unknown>[],
  room: number,
): RepaymentTicks {
  const shown = new Set(lines.map((line) => line.key))
  const inDraft = [
    ...(draft.link?.items ?? []).map((i): [string, number] => [
      i.receivableId,
      i.amountCents,
    ]),
    ...(draft.advance?.items ?? []).map((i): [string, number] => [
      chargeKey(i),
      i.amountCents,
    ]),
  ].filter(([key]) => shown.has(key))
  const suggested = options.suggestion.map((s): [string, number] => [
    s.receivableId,
    s.amountCents,
  ])
  const charges =
    options.items.length === 0
      ? lines.map((line): [string, number] => [line.key, line.leftCents])
      : []
  const proposed = suggested.length > 0 ? suggested : charges
  const fits = proposed.reduce((sum, [, cents]) => sum + cents, 0) <= room
  const ticked = inDraft.length > 0 ? inDraft : fits ? proposed : []
  return {
    checked: new Set(ticked.map(([key]) => key)),
    texts: Object.fromEntries(
      ticked.map(([key, cents]) => [key, centsToInput(cents)]),
    ),
  }
}

/** What a line takes of the transfer: 0 unticked, null not an amount. */
export function amountOf(
  line: RepaymentLine<unknown>,
  { checked, texts }: RepaymentTicks,
): number | null {
  if (!checked.has(line.key)) return 0
  if (line.charge || !(line.key in texts)) return line.leftCents
  const text = texts[line.key]
  const cents = parseEurosToCents(text)
  return cents !== null && cents > 0 ? cents : null
}

/** More than what is left on it, or not an amount. */
export function lineError(
  line: RepaymentLine<unknown>,
  ticks: RepaymentTicks,
): boolean {
  const cents = amountOf(line, ticks)
  return cents === null || cents > line.leftCents
}

/** The draft with this person's ticked lines in place of what it had of theirs. */
export function linkedDraft(
  { options, draft }: Omit<Repayment<unknown>, 'item'>,
  lines: readonly RepaymentLine<unknown>[],
  ticks: RepaymentTicks,
): RepaymentDraft {
  const contactName =
    options.contacts.find((c) => c.id === options.contactId)?.name ?? ''
  const elsewhere = linkedElsewhere(draft, lines)
  const ticked = lines.filter((line) => ticks.checked.has(line.key))
  const links = [
    ...elsewhere.links,
    ...ticked
      .filter((line) => !line.charge)
      .map((line) => ({
        receivableId: line.key,
        amountCents: amountOf(line, ticks) ?? 0,
        contactName,
        label: line.label,
      })),
  ]
  const charges = [
    ...elsewhere.charges,
    ...ticked.flatMap(({ charge, leftCents }) =>
      charge
        ? [
            {
              recurringItemId: charge.recurringItemId,
              month: charge.month,
              amountCents: leftCents,
              name: charge.name,
              contactName: charge.contactName,
            },
          ]
        : [],
    ),
  ]
  const part = options.splitId ? { splitId: options.splitId } : {}
  return {
    ...draft,
    link: links.length > 0 ? { ...part, items: links } : null,
    advance: charges.length > 0 ? { ...part, items: charges } : null,
  }
}

/** Nothing ticked any more, though the draft had something of theirs. */
function clearsDraft(
  draft: RepaymentDraft,
  lines: readonly RepaymentLine<unknown>[],
  ticks: RepaymentTicks,
): boolean {
  if (ticks.checked.size > 0) return false
  const all =
    (draft.link?.items.length ?? 0) + (draft.advance?.items.length ?? 0)
  const { links, charges } = linkedElsewhere(draft, lines)
  return all > links.length + charges.length
}

/** What the ticks come to, and whether they can be kept. */
export function repaymentState(
  repayment: Repayment<unknown>,
  lines: readonly RepaymentLine<unknown>[],
  ticks: RepaymentTicks,
) {
  const room = repaymentRoom(repayment, lines)
  const total = lines.reduce((sum, l) => sum + (amountOf(l, ticks) ?? 0), 0)
  /** What of it repays open items, not charges still to come. */
  const openCents = lines
    .filter((line) => !line.charge)
    .reduce((sum, line) => sum + (amountOf(line, ticks) ?? 0), 0)
  const invalid = lines.some((line) => lineError(line, ticks))
  const clears = clearsDraft(repayment.draft, lines, ticks)
  return {
    total,
    openCents,
    rest: room - total,
    clears,
    ok: clears || (total > 0 && total <= room && !invalid),
  }
}

/** The ticks with one line ticked or unticked. */
export function toggledTicks(
  { checked, texts }: RepaymentTicks,
  key: string,
): RepaymentTicks {
  const next = new Set(checked)
  if (!next.delete(key)) next.add(key)
  return { checked: next, texts }
}

/** What the key says: what it does, or why it can't. */
export function repaymentKeyText(
  state: { rest: number; clears: boolean; total: number },
  money: (cents: number) => string,
): string {
  if (state.rest < 0) return `${money(-state.rest)} de trop`
  if (state.clears) return 'Retirer le remboursement'
  return state.total > 0
    ? `Marquer ${money(state.total)} remboursés`
    : 'Marquer remboursé'
}
