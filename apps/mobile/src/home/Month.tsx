import { formatSignedWholeEuros } from '@capi/shared/money'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { SectionTitle } from '#/ui/SectionTitle'
import { View } from 'react-native'
import { FlowBar } from './FlowBar'
import { openPage } from './open'
import { Quiet } from './Quiet'

/**
 * « Le mois »: what was kept, then money in against money out. An empty
 * month says so, never a zero.
 */
export function MonthSection({ overview }: { overview: DashboardOverviewDto }) {
  const { incomeCents, expenseCents, netCents } = overview.current
  const title = (
    <SectionTitle onOpen={() => openPage('/budget')}>Le mois</SectionTitle>
  )
  if (overview.period.status === 'empty')
    return (
      <View style={{ gap: 6 }}>
        {title}
        <Quiet>Pas encore d’opérations</Quiet>
      </View>
    )
  return (
    <View style={{ gap: 6 }}>
      {title}
      <BigFigure
        size="card"
        name="Le mois"
        value={formatSignedWholeEuros(netCents)}
        tone={netCents > 0 ? 'good' : 'plain'}
      />
      <FlowBar
        inCents={incomeCents}
        // Negative cents: shown as an amount spent.
        outCents={Math.abs(expenseCents)}
        inLabel="Revenus"
        outLabel="Dépenses"
      />
    </View>
  )
}
