import type { CategoryIcon } from '@capi/ui'
import { useState } from 'react'
import type { ComponentProps } from 'react'
import type {
  ExpectedRepaymentDto,
  RepaymentOptionsDto,
  TransactionDto,
} from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import type { RepaymentDraft } from '@capi/shared/transaction-draft'

type CategoryIconProps = ComponentProps<typeof CategoryIcon>

/** The transfer as saved, what it can repay, and the editor's draft. */
interface Repayment {
  item: TransactionDto
  options: RepaymentOptionsDto
  draft: RepaymentDraft
}

/** One thing the transfer can pay: an open share, or a charge to come. */
export interface RepaymentLine {
  key: string
  label: string
  date: string
  /** The most it can take. */
  leftCents: number
  icon: CategoryIconProps['icon']
  color: CategoryIconProps['color']
  /** A shared charge still to come (#1038): paid whole, never in part. */
  charge: ExpectedRepaymentDto | null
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
export function repaymentLines({
  item,
  options,
  draft,
}: Repayment): RepaymentLine[] {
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
      icon: entry.category?.icon,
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
  lines: readonly RepaymentLine[],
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
  { item, options, draft }: Repayment,
  lines: readonly RepaymentLine[],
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
  { options, draft }: Omit<Repayment, 'item'>,
  lines: readonly RepaymentLine[],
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
  line: RepaymentLine,
  { checked, texts }: RepaymentTicks,
): number | null {
  if (!checked.has(line.key)) return 0
  if (line.charge || !(line.key in texts)) return line.leftCents
  const text = texts[line.key]
  const cents = parseEurosToCents(text)
  return cents !== null && cents > 0 ? cents : null
}

/** More than what is left on it, or not an amount. */
export function lineError(line: RepaymentLine, ticks: RepaymentTicks): boolean {
  const cents = amountOf(line, ticks)
  return cents === null || cents > line.leftCents
}

/** The draft with this person's ticked lines in place of what it had of theirs. */
export function linkedDraft(
  { options, draft }: Omit<Repayment, 'item'>,
  lines: readonly RepaymentLine[],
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

/**
 * The ticks of « Je rembourse » / « On me rembourse » for one person, and
 * what they come to. Only `confirm` changes the editor's draft (#435).
 */
export function useRepaymentForm(repayment: Repayment) {
  const { draft } = repayment
  const lines = repaymentLines(repayment)
  const room = repaymentRoom(repayment, lines)
  const [first] = useState(() => firstTicks(repayment, lines, room))
  const [ticks, setTicks] = useState(first)
  const total = lines.reduce((sum, l) => sum + (amountOf(l, ticks) ?? 0), 0)
  /** What of it repays open items, not charges still to come. */
  const openCents = lines
    .filter((line) => !line.charge)
    .reduce((sum, line) => sum + (amountOf(line, ticks) ?? 0), 0)
  const invalid = lines.some((line) => lineError(line, ticks))
  /** Nothing ticked any more, though the draft had something of theirs. */
  const clears = ticks.checked.size === 0 && draftHas(draft, lines)
  return {
    lines,
    ticks,
    total,
    openCents,
    rest: room - total,
    clears,
    ok: clears || (total > 0 && total <= room && !invalid),
    toggle: (key: string) =>
      setTicks(({ checked, texts }) => {
        const next = new Set(checked)
        if (!next.delete(key)) next.add(key)
        return { checked: next, texts }
      }),
    type: (key: string, text: string) =>
      setTicks(({ checked, texts }) => ({
        checked,
        texts: { ...texts, [key]: text },
      })),
    linked: () => linkedDraft(repayment, lines, ticks),
  }
}

export type RepaymentForm = ReturnType<typeof useRepaymentForm>

function draftHas(draft: RepaymentDraft, lines: readonly RepaymentLine[]) {
  const all =
    (draft.link?.items.length ?? 0) + (draft.advance?.items.length ?? 0)
  const { links, charges } = linkedElsewhere(draft, lines)
  return all > links.length + charges.length
}
