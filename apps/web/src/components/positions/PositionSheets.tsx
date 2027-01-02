import { ADD_TITLE } from '@capi/shared/titles'
import type { ComponentProps } from 'react'
import type { PositionsDto } from '#/api/types.gen'
import { LineEditor } from './LineEditor'
import type { PositionPanel } from './panel'
import { CashSheet, PriceSheet } from './PriceAndCashSheets'
import { TradeSheet } from './TradeSheet'

/** The panels of a PEA's or a compte-titres' titles, one open at a time. */
export function PositionSheets({
  account,
  positions,
  today,
  panel,
  onClose,
}: {
  account: ComponentProps<typeof CashSheet>['account']
  positions: Pick<PositionsDto, 'cashCents' | 'lines'> | undefined
  today: string
  panel: PositionPanel | null
  onClose: () => void
}) {
  const lines = positions?.lines ?? []
  const priceLine = panel?.on === 'price' ? panel.line : null
  const closeWhen = (open: boolean) => !open && onClose()
  return (
    <>
      <LineEditor
        open={panel?.on === 'line'}
        onOpenChange={closeWhen}
        accountId={account.id}
        addLabel={
          ADD_TITLE[account.type === 'securities' ? 'securities' : 'brokerage']
        }
        line={panel?.on === 'line' ? panel.line : undefined}
      />
      <TradeSheet
        accountId={account.id}
        panel={panel?.on === 'buy' || panel?.on === 'sell' ? panel : null}
        onClose={onClose}
      />
      <PriceSheet
        open={priceLine !== null}
        onOpenChange={closeWhen}
        line={priceLine}
        today={today}
      />
      <CashSheet
        open={panel?.on === 'cash'}
        onOpenChange={closeWhen}
        account={account}
        cashCents={positions?.cashCents ?? 0}
        lines={lines}
      />
    </>
  )
}
