import { BadRequestException, NotFoundException } from '@nestjs/common'
import {
  divideHalfEven,
  formatDecimal,
  parseDecimal,
  rescale,
  valueInCents,
} from '#/common/decimal'
import type { TradeDto } from './dto/positions.dto'
import type { ResolvedLine } from './statement-writes'

/** What an account holds on a day: its titles and the money not invested. */
export interface Held {
  lines: ResolvedLine[]
  cashCents: number
}

/** The most decimals of a quantity and of a unit cost in the database. */
const QUANTITY_SCALE = 18
const COST_SCALE = 12

const digitsAt = (text: string, scale: number) =>
  rescale(parseDecimal(text)!, scale).digits

/**
 * What one costs on average once more are bought: what was paid before and
 * now, over all of them. Unknown before stays unknown.
 */
function averageCost(
  line: ResolvedLine,
  { quantity, unitPriceEur }: TradeDto,
): string | null {
  if (line.unitCostEur === null) return null
  const before = digitsAt(line.quantity, QUANTITY_SCALE)
  const bought = digitsAt(quantity, QUANTITY_SCALE)
  const paid =
    before * digitsAt(line.unitCostEur, COST_SCALE) +
    bought * digitsAt(unitPriceEur, COST_SCALE)
  const digits = divideHalfEven(paid, before + bought)
  return formatDecimal({ digits, scale: COST_SCALE })
}

/** The title after the trade, or null when none is left. */
function traded(line: ResolvedLine, trade: TradeDto): ResolvedLine | null {
  const before = digitsAt(line.quantity, QUANTITY_SCALE)
  const moved = digitsAt(trade.quantity, QUANTITY_SCALE)
  const left = trade.side === 'buy' ? before + moved : before - moved
  if (left < 0n) throw new BadRequestException('More sold than held')
  if (left === 0n) return null
  return {
    ...line,
    quantity: formatDecimal({ digits: left, scale: QUANTITY_SCALE }),
    // Selling some leaves what the others cost.
    unitCostEur:
      trade.side === 'buy' ? averageCost(line, trade) : line.unitCostEur,
  }
}

/**
 * The account once a title it holds is bought or sold: the money of a sale
 * joins what is not invested, a purchase takes from it what it can (money
 * nobody noted there came from the bank).
 */
export function afterTrade(
  { lines, cashCents }: Held,
  securityId: string | undefined,
  trade: TradeDto,
): Held {
  const line = lines.find((one) => one.securityId === securityId)
  if (!line) throw new NotFoundException('No such line')
  const after = traded(line, trade)
  const amount = Number(valueInCents(trade.quantity, trade.unitPriceEur))
  if (!Number.isSafeInteger(cashCents + amount)) {
    throw new BadRequestException('Amount out of range')
  }
  return {
    lines: lines.flatMap((one) => (one === line ? (after ?? []) : one)),
    cashCents:
      trade.side === 'sell'
        ? cashCents + amount
        : Math.max(0, cashCents - amount),
  }
}
