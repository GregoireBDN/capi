import { ADD_TITLE } from '@capi/shared/titles'
import type { ComponentProps } from 'react'
import type { PositionLineDto, PositionsDto } from '#/api/types.gen'
import { LineEditor } from './LineEditor'
import { CashSheet, PriceSheet } from './PriceAndCashSheets'

/** The panels of a PEA's or a compte-titres' lines: one, its price, the cash. */
export function PositionSheets({
  account,
  positions,
  today,
  lineEditor,
  onLineClose,
  priceLine,
  onPriceClose,
  cashOpen,
  onCashOpenChange,
}: {
  account: ComponentProps<typeof CashSheet>['account']
  positions: Pick<PositionsDto, 'cashCents' | 'lines'> | undefined
  today: string
  /** Without a `line`, a new one. */
  lineEditor: { open: boolean; line?: PositionLineDto }
  onLineClose: () => void
  priceLine: PositionLineDto | null
  onPriceClose: () => void
  cashOpen: boolean
  onCashOpenChange: (open: boolean) => void
}) {
  const lines = positions?.lines ?? []
  return (
    <>
      <LineEditor
        open={lineEditor.open}
        onOpenChange={(open) => !open && onLineClose()}
        accountId={account.id}
        addLabel={
          ADD_TITLE[account.type === 'securities' ? 'securities' : 'brokerage']
        }
        line={lineEditor.line}
      />
      <PriceSheet
        open={priceLine !== null}
        onOpenChange={(open) => !open && onPriceClose()}
        line={priceLine}
        today={today}
      />
      <CashSheet
        open={cashOpen}
        onOpenChange={onCashOpenChange}
        account={account}
        cashCents={positions?.cashCents ?? 0}
        lines={lines}
      />
    </>
  )
}
