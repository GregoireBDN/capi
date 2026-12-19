import type {
  ContactOwedDto,
  ExpectedRepaymentDto,
  ReceivableDto,
} from '#/api/types.gen'

/** One line of the recap: what is left of an item, signed for the owner. */
export interface RecapLine {
  key: string
  name: string
  /** `YYYY-MM-DD`. */
  date: string
  /** What is left, integer cents, always positive. */
  cents: number
  /** Repaid or let go already, shown beside (« sur 70,11 € »). */
  ofCents: number | null
  color: string | null
  /** The category's icon name (`CATEGORY_ICONS`), null for none. */
  icon: string | null
}

/** A line of what was left before the start: + they owe, − he owes. */
export interface BeforeLine extends RecapLine {
  sign: 1 | -1
}

/** A charge to come: a line the owner ticks to settle it ahead. */
export interface ComingLine extends RecapLine {
  charge: ExpectedRepaymentDto
}

/**
 * The transfer between the owner and a person (#1178, the owner's « A · La
 * liste »): what they owe him (he paid, their share), what he owes them
 * (they paid, his share), and their charges to come he picks to settle
 * ahead. `netCents` > 0: they transfer to him; < 0: he transfers to them.
 */
export interface TransferRecap {
  theirs: RecapLine[]
  mine: RecapLine[]
  /** What they already sent on their open items, one line per transfer. */
  theirPayments: RecapLine[]
  /** What the owner already sent on his open items. */
  myPayments: RecapLine[]
  coming: ComingLine[]
  /** The ticked charges to come. */
  ticked: ComingLine[]
  theirsCents: number
  mineCents: number
  theirPaymentsCents: number
  myPaymentsCents: number
  tickedCents: number
  /**
   * Left open from before `from` (#1213): what the open balance holds
   * beyond the lines since then, so the blocks always add up to the net.
   */
  beforeCents: number
  /**
   * The expenses behind `beforeCents`, each at what was left of it on the
   * start day (#1213, « Avant décembre »).
   */
  before: BeforeLine[]
  /** `YYYY-MM-DD`: the lines start there; null: what is still open only. */
  from: string | null
  netCents: number
}

export const chargeKey = (charge: ExpectedRepaymentDto) =>
  `${charge.recurringItemId}:${charge.month}`

/** What is left to settle ahead of a charge (net of what was paid ahead). */
const chargeLeft = (charge: ExpectedRepaymentDto) =>
  Math.max(charge.expectedCents - charge.receivedCents, 0)

const byDate = <T extends { date: string }>(a: T, b: T) =>
  a.date.localeCompare(b.date)

/** An open item at its share (what was let go left out). */
function itemLine(item: ReceivableDto): RecapLine {
  const cents = item.leftCents + item.repaidCents
  return {
    key: item.id,
    name: item.label,
    date: item.bookingDate,
    cents,
    ofCents: cents < item.amountCents ? item.amountCents : null,
    color: item.category?.color ?? null,
    icon: item.category?.icon ?? null,
  }
}

/**
 * What was already paid on these items, one line per transfer (offsets move
 * no money: left out); `from`: only the transfers since that day.
 */
function paymentLines(
  items: readonly ReceivableDto[],
  from: string,
): RecapLine[] {
  const byTransfer = new Map<string, RecapLine>()
  for (const item of items) {
    for (const payment of item.payments) {
      if ((payment.offsetId ?? null) !== null) continue
      if (payment.paidOn < from) continue
      const key = payment.transactionId ?? payment.id
      const line = byTransfer.get(key)
      if (line) {
        line.cents += payment.amountCents
      } else {
        byTransfer.set(key, {
          key,
          name: payment.label ?? 'Virement',
          date: payment.paidOn,
          cents: payment.amountCents,
          ofCents: null,
          color: null,
          icon: 'landmark',
        })
      }
    }
  }
  return [...byTransfer.values()].sort(byDate)
}

type Sides = Pick<ContactOwedDto, 'owedToMe' | 'iOwe'>

const allOf = (side: Sides['owedToMe']) => [...side.open, ...side.history]

/** Money sent on an item since `from` (offsets left out). */
const paidSince = (item: ReceivableDto, from: string) =>
  item.payments
    .filter((p) => (p.offsetId ?? null) === null && p.paidOn >= from)
    .reduce((sum, p) => sum + p.amountCents, 0)

/**
 * The items booked before `from` still owed on that day, each at what was
 * left then (what is left now plus what was sent since); a « Compensé »
 * line keeps the lines adding up to `beforeCents` when offsets moved it.
 */
function beforeLines(
  data: Sides,
  from: string,
  beforeCents: number,
): BeforeLine[] {
  const side = (items: readonly ReceivableDto[], sign: 1 | -1) =>
    items
      .filter((item) => item.bookingDate < from)
      .map((item) => ({
        ...itemLine(item),
        cents: Math.max(item.leftCents, 0) + paidSince(item, from),
        ofCents: null,
        sign,
      }))
      .filter((line) => line.cents > 0)
  const lines = [
    ...side(allOf(data.owedToMe), 1),
    ...side(allOf(data.iOwe), -1),
  ].sort(byDate)
  const rest =
    beforeCents - lines.reduce((sum, line) => sum + line.sign * line.cents, 0)
  if (rest !== 0) {
    lines.push({
      key: 'offset',
      name: 'Compensé',
      date: from,
      cents: Math.abs(rest),
      ofCents: null,
      color: null,
      icon: null,
      sign: rest > 0 ? 1 : -1,
    })
  }
  return lines
}

/** Charges still to settle, soonest first (none already fully paid ahead). */
export function comingLines(
  charges: readonly ExpectedRepaymentDto[],
): ComingLine[] {
  return charges
    .filter((charge) => chargeLeft(charge) > 0)
    .map((charge) => ({
      key: chargeKey(charge),
      name: charge.name,
      date: charge.date,
      cents: chargeLeft(charge),
      ofCents: charge.receivedCents > 0 ? charge.expectedCents : null,
      color: charge.categoryColor,
      icon: charge.categoryIcon,
      charge,
    }))
    .sort(byDate)
}

/**
 * Ticked by default: the charges of the first month to come (« régler
 * d'avance par défaut »), so one transfer covers the month to its end.
 */
export function defaultTicks(coming: readonly ComingLine[]): Set<string> {
  const first = coming.map((line) => line.charge.month).sort()[0]
  return new Set(
    coming.filter((line) => line.charge.month === first).map((l) => l.key),
  )
}

const total = (lines: readonly RecapLine[]) =>
  lines.reduce((sum, line) => sum + line.cents, 0)

/**
 * Where the refund starts by default: the oldest expense still open, so
 * every line still owed shows; null when nothing is open.
 */
export function defaultFrom(data: Sides): string | null {
  const open = [...data.owedToMe.open, ...data.iOwe.open].filter(
    (item) => item.leftCents > 0,
  )
  return open.map((item) => item.bookingDate).sort()[0] ?? null
}

/**
 * Every shared expense both ways, newest first: where the owner picks the
 * start of the refund (« depuis les courses du 2 déc. », #1213).
 */
export function startChoices(data: Sides): ReceivableDto[] {
  return [...allOf(data.owedToMe), ...allOf(data.iOwe)].sort(
    (a, b) =>
      b.bookingDate.localeCompare(a.bookingDate) || a.id.localeCompare(b.id),
  )
}

/**
 * The refund (#1178, #1213): from `from` on, every expense each paid for
 * the other (settled or not) and every transfer, plus what was still open
 * from before (`beforeCents`), plus the ticked charges to come. The net is
 * always what is open today plus the ticked charges, whatever the start.
 */
export function transferRecap(
  data: Sides,
  charges: readonly ExpectedRepaymentDto[],
  {
    ticks,
    from = defaultFrom(data),
  }: {
    /** The charges to come ticked (`chargeKey`). */
    ticks: ReadonlySet<string>
    /** The start day; by default the oldest expense still open. */
    from?: string | null
  },
): TransferRecap {
  const since = (item: ReceivableDto) =>
    from !== null && item.bookingDate >= from
  const theirItems = allOf(data.owedToMe).filter(since)
  const myItems = allOf(data.iOwe).filter(since)
  const theirs = theirItems.map(itemLine).filter((l) => l.cents > 0)
  const mine = myItems.map(itemLine).filter((l) => l.cents > 0)
  theirs.sort(byDate)
  mine.sort(byDate)
  const theirPayments =
    from === null ? [] : paymentLines(allOf(data.owedToMe), from)
  const myPayments = from === null ? [] : paymentLines(allOf(data.iOwe), from)
  const coming = comingLines(charges)
  const ticked = coming.filter((line) => ticks.has(line.key))
  const theirsCents = total(theirs)
  const mineCents = total(mine)
  const theirPaymentsCents = total(theirPayments)
  const myPaymentsCents = total(myPayments)
  const tickedCents = total(ticked)
  const left = (items: readonly ReceivableDto[]) =>
    items.reduce((sum, item) => sum + Math.max(item.leftCents, 0), 0)
  const openCents = left(data.owedToMe.open) - left(data.iOwe.open)
  const linesCents =
    theirsCents - theirPaymentsCents - (mineCents - myPaymentsCents)
  const beforeCents = openCents - linesCents
  return {
    theirs,
    mine,
    theirPayments,
    myPayments,
    coming,
    ticked,
    theirsCents,
    mineCents,
    theirPaymentsCents,
    myPaymentsCents,
    tickedCents,
    beforeCents,
    before: from === null ? [] : beforeLines(data, from, beforeCents),
    from,
    netCents: openCents + tickedCents,
  }
}
