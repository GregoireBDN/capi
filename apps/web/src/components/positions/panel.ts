import type { TradeSide } from '@capi/shared/trades'
import type { PositionLineDto } from '#/api/types.gen'

/** A title held, bought or sold (#1956). */
export interface TradePanel {
  on: TradeSide
  line: PositionLineDto
}

/**
 * What is open on the titles of an account: one of them (a new one without a
 * `line`), bought or sold, its price, or the money not invested.
 */
export type PositionPanel =
  | TradePanel
  | { on: 'line'; line?: PositionLineDto }
  | { on: 'price'; line: PositionLineDto }
  | { on: 'cash' }
