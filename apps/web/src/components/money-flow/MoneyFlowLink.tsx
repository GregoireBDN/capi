import { IconDisc, ItemRow } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { WaypointsIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/**
 * The way into « Où va l'argent » from Bilans (#998): one row, few words,
 * drawn like the page's other rows (a pale disc, #1550).
 */
export function MoneyFlowLink({ month }: { month: string }) {
  return (
    <ItemRow
      asChild
      variant="card"
      leading={
        <IconDisc color="var(--chart-income)" tone="tint" size="lg">
          <WaypointsIcon />
        </IconDisc>
      }
      title="Répartition"
    >
      <Link to={ROUTES.moneyFlow} search={{ month }} />
    </ItemRow>
  )
}
