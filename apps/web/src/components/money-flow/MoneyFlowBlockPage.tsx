import { useQuery } from '@tanstack/react-query'
import type { MoneyFlowBlockKey } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { MonthTitleKeys, MonthTitleLabel } from '#/components/month'
import { ROUTES } from '#/lib/routes'
import { BLOCK_LOOKS } from './blocks'
import { BLOCK_ICONS, BlockFlowCards } from './FlowCards'
import { FlowState } from './MoneyFlowPage'
import { moneyFlowQuery } from './queries'

interface BlockPageProps {
  block: MoneyFlowBlockKey
  month: string
  onMonthChange: (month: string) => void
}

/**
 * One card of « Où va l'argent » in full (#998): a page with its way back,
 * never a sheet (the owner's ask), the block flowing to its categories.
 */
export function MoneyFlowBlockPage({
  block,
  month,
  onMonthChange,
}: BlockPageProps) {
  const flow = useQuery(moneyFlowQuery(month))
  const look = BLOCK_LOOKS[block]
  const Icon = BLOCK_ICONS[block]
  const data = flow.data
  const found = data?.blocks.find((b) => b.key === block)
  return (
    <div className="@container mx-auto max-w-2xl space-y-4 pb-4">
      <PageHeader
        title={look.name}
        back={{ label: 'Répartition', to: ROUTES.moneyFlow, search: { month } }}
        leading={<PageTile icon={<Icon />} back />}
        // A block's name can be long: the keys go under it when both
        // don't fit (#1206).
        description={
          <MonthTitleLabel month={month} onMonthChange={onMonthChange} />
        }
        trailing={
          <MonthTitleKeys month={month} onMonthChange={onMonthChange} />
        }
      />
      <FlowState query={flow}>
        {found && <BlockFlowCards block={found} />}
      </FlowState>
    </div>
  )
}
