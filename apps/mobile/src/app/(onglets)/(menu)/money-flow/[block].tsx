import { FLOW_TITLE, BLOCK_NAMES, isBlockKey } from '@capi/shared/money-flow'
import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'
import type { MoneyFlowBlockKey } from '#/api/types.gen'
import { BlockParts } from '#/flow/BlockParts'
import { FlowMonth, useFlowMonth } from '#/flow/FlowMonth'
import { FlowState } from '#/flow/FlowState'
import { BLOCK_LOOKS } from '#/flow/looks'
import { moneyFlowQuery } from '#/flow/queries'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { BigFigure } from '#/ui/BigFigure'
import { EmptyState } from '#/ui/EmptyState'

/**
 * One block of « Répartition » in full (#998): a page with its way back,
 * never a panel (the owner's ask), its total then its categories.
 */
function Block({ block }: { block: MoneyFlowBlockKey }) {
  const theme = useTheme()
  const { month, previous } = useFlowMonth()
  const flow = useQuery(moneyFlowQuery(month))
  const look = BLOCK_LOOKS[block]
  const name = BLOCK_NAMES[block]
  return (
    <Screen>
      <View style={{ gap: 14 }}>
        <PageHeader
          title={name}
          icon={look.icon}
          color={theme[look.tone]}
          back={{
            label: FLOW_TITLE,
            href: `/money-flow?month=${month}`,
          }}
        />
        <FlowMonth month={month} previous={previous} />
      </View>
      <FlowState flow={flow}>
        {(data) => {
          const found = data.blocks.find(({ key }) => key === block)
          if (!found)
            return <EmptyState icon={look.icon} title="Rien ce mois-ci" />
          return (
            <>
              <BigFigure value={formatWholeEuros(found.amountCents)} />
              <BlockParts block={found} />
            </>
          )
        }}
      </FlowState>
    </Screen>
  )
}

export default function MoneyFlowBlockRoute() {
  const { block } = useLocalSearchParams<{ block: string }>()
  if (!isBlockKey(block)) return <Redirect href="/money-flow" />
  return (
    <Gated path="/money-flow">
      <Block block={block} />
    </Gated>
  )
}
