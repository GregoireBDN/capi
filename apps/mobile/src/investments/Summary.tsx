import { formatSignedRate } from '@capi/shared/accounts'
import { investedSourceText, takesInvestedBase } from '@capi/shared/invested'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { valueAgeText } from '@capi/shared/positions'
import { PiggyBank, TrendingUp } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { Warnings } from '#/crypto/AccountSummary'
import { gainColor, Words } from '#/crypto/AssetCard'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { FactRow } from './FactRow'
import { openInvested } from './open'

/**
 * The value on the page (#360, #413): « Valeur au 31 oct. », the figure in
 * whole euros (« ≈ » and « estimée » for a month end without a statement,
 * #939), its result under it (#1340), then the warning of a value grown
 * old.
 */
export function InvestmentValue({
  performance,
  today,
}: {
  performance: AccountPerformanceDto
  today: string
}) {
  const theme = useTheme()
  const { valueCents, valueDate, valueEstimated } = performance
  const { gainCents, contributionsCents } = performance
  const year = today.slice(0, 4)
  const label = [
    valueEstimated ? 'Valeur estimée' : 'Valeur',
    valueDate && `au ${formatShortDay(valueDate, year)}`,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <BigFigure
      label={label}
      value={
        valueCents === null
          ? '—'
          : `${valueEstimated ? '≈ ' : ''}${formatWholeEuros(valueCents)}`
      }
    >
      {gainCents !== null && contributionsCents !== null && (
        <View
          accessible
          style={{
            gap: 6,
            marginTop: -6,
            paddingHorizontal: 5,
            flexDirection: 'row',
            flexWrap: 'wrap',
          }}
        >
          <T
            size={16.5}
            weight={600}
            tabular
            color={gainColor(gainCents, theme)}
          >
            {signedFigure(gainCents, performance.returnRate)}
          </T>
          <T size={16.5} color={theme.muted}>
            de résultat
          </T>
        </View>
      )}
      {performance.stale && valueDate && (
        <Warnings
          lines={[valueAgeText(valueDate, performance.daysSinceLatest ?? 0)]}
        />
      )}
    </BigFigure>
  )
}

/** « +485 € · +3,5 % ». */
function signedFigure(cents: number, rate: number | null): string {
  const figure = `${cents > 0 ? '+' : ''}${formatWholeEuros(cents)}`
  return rate === null ? figure : `${figure} · ${formatSignedRate(rate)}`
}

/**
 * What the value is made of, one card of rows like Réglages (#1340, the
 * owner's « Lignes comme Réglages »): « Investi » (it opens its panel where
 * the owner types it, « À renseigner » when unknown), « Sur 1 an », then
 * the account's own rows (a PEA's ceiling, 5 years and opening day, a
 * compte-titres' dividends). No bar, no gauge: one figure per row.
 */
export function InvestmentResult({
  account,
  performance,
  children,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  children?: ReactNode
}) {
  const theme = useTheme()
  const { contributionsCents, gainCents, sinceOneYear } = performance
  const known = contributionsCents !== null && gainCents !== null
  const editable = takesInvestedBase(account) && account.archivedAt === null
  const source = known ? investedSourceText(account, performance) : null
  const linked = performance.linkedAfterValueCents
  return (
    <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
      <FactRow
        icon={PiggyBank}
        color={theme.chart7}
        label="Investi"
        value={known ? formatWholeEuros(contributionsCents) : 'À renseigner'}
        quiet={!known}
        onPress={editable ? () => openInvested(account.id) : undefined}
      />
      {sinceOneYear && (
        <FactRow
          icon={TrendingUp}
          color={theme.chart2}
          label="Sur 1 an"
          value={signedFigure(
            sinceOneYear.changeCents,
            sinceOneYear.changeRate,
          )}
          tone={gainColor(sinceOneYear.changeCents, theme)}
        />
      )}
      {children}
      {/* Where it is typed, its panel says where it comes from (#413). */}
      {source && !editable && <Words>{source}</Words>}
      {known && linked !== 0 && (
        <Words>
          {`${formatCents(Math.abs(linked))} ${linked > 0 ? 'versés' : 'retirés'} depuis la dernière valeur : ils compteront avec la prochaine.`}
        </Words>
      )}
    </Card>
  )
}
