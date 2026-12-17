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
  coming: ComingLine[]
  /** The ticked charges to come. */
  ticked: ComingLine[]
  theirsCents: number
  mineCents: number
  tickedCents: number
  netCents: number
}

export const chargeKey = (charge: ExpectedRepaymentDto) =>
  `${charge.recurringItemId}:${charge.month}`

/** What is left to settle ahead of a charge (net of what was paid ahead). */
export const chargeLeft = (charge: ExpectedRepaymentDto) =>
  Math.max(charge.expectedCents - charge.receivedCents, 0)

const byDate = <T extends { date: string }>(a: T, b: T) =>
  a.date.localeCompare(b.date)

function itemLine(item: ReceivableDto): RecapLine {
  return {
    key: item.id,
    name: item.label,
    date: item.bookingDate,
    cents: item.leftCents,
    ofCents: item.leftCents < item.amountCents ? item.amountCents : null,
    color: item.category?.color ?? null,
  }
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

export function transferRecap(
  data: Pick<ContactOwedDto, 'owedToMe' | 'iOwe'>,
  charges: readonly ExpectedRepaymentDto[],
  ticks: ReadonlySet<string>,
): TransferRecap {
  const theirs = data.owedToMe.open
    .filter((item) => item.leftCents > 0)
    .map(itemLine)
    .sort(byDate)
  const mine = data.iOwe.open
    .filter((item) => item.leftCents > 0)
    .map(itemLine)
    .sort(byDate)
  const coming = comingLines(charges)
  const ticked = coming.filter((line) => ticks.has(line.key))
  const theirsCents = total(theirs)
  const mineCents = total(mine)
  const tickedCents = total(ticked)
  return {
    theirs,
    mine,
    coming,
    ticked,
    theirsCents,
    mineCents,
    tickedCents,
    netCents: theirsCents - mineCents + tickedCents,
  }
}
