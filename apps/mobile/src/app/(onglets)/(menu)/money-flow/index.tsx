import { FLOW_TITLE, SOURCE_NAMES, takenNote } from '@capi/shared/money-flow'
import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { Waypoints } from 'lucide-react-native'
import { View } from 'react-native'
import { FlowBlocks } from '#/flow/FlowBlocks'
import { FlowCard } from '#/flow/FlowCard'
import { FlowMonth, useFlowMonth } from '#/flow/FlowMonth'
import { FlowState } from '#/flow/FlowState'
import { moneyFlowQuery } from '#/flow/queries'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { BigFigure } from '#/ui/BigFigure'
import { T } from '#/ui/T'

/**
 * « Où va l'argent » (#998): the month's money in as the page's figure, the
 * whole flow as a small picture to open, then a card per block, as on the
 * web (#1552).
 */
function MoneyFlow() {
  const theme = useTheme()
  const { month, previous } = useFlowMonth()
  const flow = useQuery(moneyFlowQuery(month))
  return (
    <Screen>
      <View style={{ gap: 14 }}>
        <PageHeader
          title={FLOW_TITLE}
          icon={Waypoints}
          back={{ label: 'Bilan', href: `/month-review?month=${month}` }}
        />
        <FlowMonth month={month} previous={previous} />
      </View>
      <FlowState flow={flow}>
        {(data) => {
          const [main, ...others] = data.sources
          return (
            <>
              <BigFigure
                label={SOURCE_NAMES[main.key]}
                value={formatWholeEuros(main.amountCents)}
              >
                {others.length > 0 && (
                  <T
                    size={16.5}
                    color={theme.muted}
                    tabular
                    style={{ paddingHorizontal: 5 }}
                  >
                    {takenNote(others)}
                  </T>
                )}
              </BigFigure>
              <FlowCard data={data} />
              <FlowBlocks data={data} />
            </>
          )
        }}
      </FlowState>
    </Screen>
  )
}

export default function MoneyFlowRoute() {
  return (
    <Gated path="/money-flow">
      <MoneyFlow />
    </Gated>
  )
}
