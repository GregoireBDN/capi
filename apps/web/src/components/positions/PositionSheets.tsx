import { ADD_TITLE } from '@capi/shared/titles'
import type { ComponentProps } from 'react'
import type { PositionsDto } from '#/api/types.gen'
import { LineEditor } from './LineEditor'
import type { PositionPanel } from './panel'
import { CashSheet } from './PriceAndCashSheets'
import { TitleSheet } from './TitleSheet'

/** The panels of a PEA's or a compte-titres' titles, one open at a time. */
export function PositionSheets({
  account,
  positions,
  writable,
  today,
  panel,
  onClose,
}: {
  account: ComponentProps<typeof CashSheet>['account']
  positions: PositionsDto | undefined
  writable: boolean
  today: string
  panel: PositionPanel | null
  onClose: () => void
}) {
  const lines = positions?.lines ?? []
  // As it is now: one sold whole or taken off closes its panel.
  const title =
    panel?.on === 'title'
      ? (lines.find((line) => line.isin === panel.isin) ?? null)
      : null
  const where = account.type === 'securities' ? 'securities' : 'brokerage'
  const closeWhen = (open: boolean) => !open && onClose()
  return (
    <>
      <LineEditor
        open={panel?.on === 'add'}
        onOpenChange={closeWhen}
        accountId={account.id}
        addLabel={ADD_TITLE[where]}
      />
      <TitleSheet
        accountId={account.id}
        totalCents={positions?.totals.pricedValueCents ?? 0}
        where={where}
        writable={writable}
        line={title}
        today={today}
        onClose={onClose}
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
