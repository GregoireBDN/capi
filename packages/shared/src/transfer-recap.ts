import type { FigureSlice } from './figure-bar'

/** What the refund reads of an item owed either way. */
export interface RecapItem {
  id: string
  label: string
  bookingDate: string
  amountCents: number
  leftCents: number
  repaidCents: number
  category: { color: string | null; icon: string | null } | null
  payments: readonly {
    id: string
    transactionId: string | null
    amountCents: number
    paidOn: string
    label: string | null
  }[]
}

/** A shared charge to come. */
export interface RecapCharge {
  recurringItemId: string
  month: string
  name: string
  date: string
  expectedCents: number
  receivedCents: number
  categoryColor: string | null
  categoryIcon: string | null
}

interface RecapSide<TItem> {
  open: readonly TItem[]
  history: readonly TItem[]
}

/** A person's page, as far as the refund reads it. */
export interface RecapData<TItem extends RecapItem = RecapItem> {
  owedToMe: RecapSide<TItem>
  iOwe: RecapSide<TItem>
}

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
interface BeforeLine extends RecapLine {
  sign: 1 | -1
}

/** A charge to come: a line the owner ticks to settle it ahead. */
export interface ComingLine<
  TCharge extends RecapCharge = RecapCharge,
> extends RecapLine {
  charge: TCharge
}

/**
 * The transfer between the owner and a person (#1178, the owner's « A · La
 * liste »): what they owe him (he paid, their share), what he owes them
 * (they paid, his share), and their charges to come he picks to settle
 * ahead. `netCents` > 0: they transfer to him; < 0: he transfers to them.
 */
export interface TransferRecap<TCharge extends RecapCharge = RecapCharge> {
  theirs: RecapLine[]
  mine: RecapLine[]
  /** What they already sent on their open items, one line per transfer. */
  theirPayments: RecapLine[]
  /** What the owner already sent on his open items. */
  myPayments: RecapLine[]
  coming: ComingLine<TCharge>[]
  /** The ticked charges to come. */
  ticked: ComingLine<TCharge>[]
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

export const chargeKey = (charge: RecapCharge) =>
  `${charge.recurringItemId}:${charge.month}`

/** What is left to settle ahead of a charge (net of what was paid ahead). */
const chargeLeft = (charge: RecapCharge) =>
  Math.max(charge.expectedCents - charge.receivedCents, 0)

const byDate = <T extends { date: string }>(a: T, b: T) =>
  a.date.localeCompare(b.date)

/** An open item at its share (what was let go left out). */
function itemLine(item: RecapItem): RecapLine {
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
 * What was already paid on these items, one line per transfer; `from`: only
 * the transfers since that day.
 */
function paymentLines(items: readonly RecapItem[], from: string): RecapLine[] {
  const byTransfer = new Map<string, RecapLine>()
  for (const item of items) {
    for (const payment of item.payments) {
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

type Sides = RecapData

const allOf = <TItem>(side: RecapSide<TItem>) => [...side.open, ...side.history]

/** Money sent on an item since `from`. */
const paidSince = (item: RecapItem, from: string) =>
  item.payments
    .filter((p) => p.paidOn >= from)
    .reduce((sum, p) => sum + p.amountCents, 0)

/**
 * The items booked before `from` still owed on that day, each at what was
 * left then (what is left now plus what was sent since): they add up to
 * `beforeCents`.
 */
function beforeLines(data: Sides, from: string): BeforeLine[] {
  const side = (items: readonly RecapItem[], sign: 1 | -1) =>
    items
      .filter((item) => item.bookingDate < from)
      .map((item) => ({
        ...itemLine(item),
        cents: Math.max(item.leftCents, 0) + paidSince(item, from),
        ofCents: null,
        sign,
      }))
      .filter((line) => line.cents > 0)
  return [...side(allOf(data.owedToMe), 1), ...side(allOf(data.iOwe), -1)].sort(
    byDate,
  )
}

/** Charges still to settle, soonest first (none already fully paid ahead). */
export function comingLines<TCharge extends RecapCharge>(
  charges: readonly TCharge[],
): ComingLine<TCharge>[] {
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
 * Every charge to come ticked by default: one transfer covers all that is
 * planned (the owner, 2026-12-19: « j'ai pas envie qu'elle me fasse
 * plusieurs virements »).
 */
export function defaultTicks(coming: readonly ComingLine[]): Set<string> {
  return new Set(coming.map((line) => line.key))
}

const total = (lines: readonly RecapLine[]) =>
  lines.reduce((sum, line) => sum + line.cents, 0)

/**
 * Where the refund starts by default: the oldest expense still open, so
 * every line still owed shows; null when nothing is open.
 */
function defaultFrom(data: Sides): string | null {
  const open = [...data.owedToMe.open, ...data.iOwe.open].filter(
    (item) => item.leftCents > 0,
  )
  return open.map((item) => item.bookingDate).sort()[0] ?? null
}

/**
 * Every shared expense both ways, newest first: where the owner picks the
 * start of the refund (« depuis les courses du 2 déc. », #1213).
 */
export function startChoices<TItem extends RecapItem>(
  data: RecapData<TItem>,
): TItem[] {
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
export function transferRecap<TCharge extends RecapCharge>(
  data: Sides,
  charges: readonly TCharge[],
  {
    ticks,
    from = defaultFrom(data),
  }: {
    /** The charges to come ticked (`chargeKey`). */
    ticks: ReadonlySet<string>
    /** The start day; by default the oldest expense still open. */
    from?: string | null
  },
): TransferRecap<TCharge> {
  const since = (item: RecapItem) => from !== null && item.bookingDate >= from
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
  const left = (items: readonly RecapItem[]) =>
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
    before: from === null ? [] : beforeLines(data, from),
    from,
    netCents: openCents + tickedCents,
  }
}

/** The refund in three parts, signed for the owner (+ they owe him). */
export interface RefundParts {
  before: number
  month: number
  coming: number
  /** The last ticked charge's day, `YYYY-MM-DD`. */
  dueOn: string | null
}

export function refundParts(
  recap: Pick<
    TransferRecap,
    'beforeCents' | 'netCents' | 'tickedCents' | 'ticked'
  >,
): RefundParts {
  return {
    before: recap.beforeCents,
    month: recap.netCents - recap.beforeCents - recap.tickedCents,
    coming: recap.tickedCents,
    dueOn:
      recap.ticked
        .map((line) => line.date)
        .sort()
        .at(-1) ?? null,
  }
}

/**
 * Who owes, under the person's name (the owner, 2026-12-31: « en
 * sous-titre, en dessous le nom »): « Vous doit », « Vous lui devez »,
 * « Quittes »; null once all is paid, which the page says itself.
 */
export function wayWords(refund: {
  net: number
  when: string | null
}): string | null {
  if (refund.net === 0) return refund.when === null ? null : 'Quittes'
  return refund.net < 0 ? 'Vous lui devez' : 'Vous doit'
}

/**
 * When the charges to come fall, in the bar's own words (the owner,
 * 2026-12-31: « jusqu'au 5 janv. » under the bar was « trop mal placé »):
 * « le 5 janv. », « d'ici le 5 janv. » when they have several days. Null
 * with nothing to come.
 */
export function comingWhen(
  lines: readonly { date: string }[],
  day: (date: string) => string,
): string | null {
  const days = [...new Set(lines.map(({ date }) => date))].sort()
  const last = days.at(-1)
  if (!last) return null
  return `${days.length > 1 ? 'd’ici le' : 'le'} ${day(last)}`
}

/**
 * What a person's figure is made of, as the slices of its thick bar (the
 * owner's « une barre un peu épaisse », 2026-12-31): what is open today,
 * then what is still to come, pale, with its day (`comingWhen`); `owe` for
 * what the owner owes. A part that goes the other way than the figure says
 * who owes it, « Vous devez 17 € », never « −17 € » (he did not understand
 * it). The person's name is the page's title, never repeated. A part at
 * zero is left out.
 */
export function refundSlices(
  netCents: number,
  comingCents: number,
  { text, when }: { text: (cents: number) => string; when: string | null },
): FigureSlice[] {
  const parts = [
    {
      cents: netCents - comingCents,
      said: 'aujourd’hui',
      verbs: ['Vous devez', 'On vous doit'],
    },
    {
      cents: comingCents,
      said: when ?? 'à venir',
      verbs: ['Vous devrez', 'On vous devra'],
    },
  ]
  return parts
    .map(({ cents, said, verbs }, index) => {
      const owe = cents < 0
      const amount = text(Math.abs(cents))
      return {
        size: Math.abs(cents),
        text:
          owe === netCents < 0
            ? `${amount} ${said}`
            : `${verbs[owe ? 0 : 1]} ${amount}`,
        mine: true,
        pale: index === 1,
        owe,
      }
    })
    .filter(({ size }) => size > 0)
}
