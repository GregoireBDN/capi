import { useQuery } from '@tanstack/react-query'
import type { MoneyFlowBlockKey } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { MonthNavigator } from '#/components/month/MonthNavigator'
import { MonthToolbar } from '#/components/month/MonthToolbar'
import { ROUTES } from '#/lib/routes'
import { BLOCK_LOOKS, partName } from './blocks'
import { FlowChart } from './FlowChart'
import { FlowState, Stat } from './MoneyFlowPage'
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
  const data = flow.data
  const found = data?.blocks.find((b) => b.key === block)
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-4">
      <PageHeader
        title={look.name}
        back={{
          label: "Où va l'argent",
          to: ROUTES.moneyFlow,
          search: { month },
        }}
      />
      <MonthToolbar
        navigator={
          <MonthNavigator month={month} onMonthChange={onMonthChange} />
        }
        period={data?.period}
      />
      <FlowState query={flow}>
        <Stat
          label={look.name}
          color={look.color}
          cents={found?.amountCents ?? 0}
        />
        {found && (
          <section className="glass-card rounded-card p-3">
            <FlowChart
              label={look.name}
              sources={[
                {
                  key: block,
                  amountCents: found.amountCents,
                  look: { ...look, name: '' },
                },
              ]}
              cards={found.parts.map((part) => ({
                key: part.key,
                amountCents: part.amountCents,
                look,
                name: partName(part),
                plain: true,
              }))}
            />
          </section>
        )}
      </FlowState>
    </div>
  )
}
