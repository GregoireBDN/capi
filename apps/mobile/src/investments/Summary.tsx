import { signedCents } from '@capi/shared/accounts'
import { changePeriodText } from '@capi/shared/crypto-account'
import { investedSourceText, takesInvestedBase } from '@capi/shared/invested'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { valueAgeText } from '@capi/shared/positions'
import { Pencil, PencilLine } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { GainFact, Warnings } from '#/crypto/AccountSummary'
import { gainColor, Words } from '#/crypto/AssetCard'
import { mix, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { openInvested } from './open'

/**
 * The value on the page (#360, #413): « Valeur au 31 oct. », the figure in
 * whole euros (« ≈ » and « estimée » for a month end without a statement,
 * #939), its change since the value before, then the warning of a value
 * grown old.
 */
export function InvestmentValue({
  performance,
  today,
}: {
  performance: AccountPerformanceDto
  today: string
}) {
  const theme = useTheme()
  const { valueCents, valueDate, valueEstimated, sincePrevious } = performance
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
      {sincePrevious && (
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
            color={gainColor(sincePrevious.changeCents, theme)}
          >
            {signedCents(sincePrevious.changeCents)}
          </T>
          <T size={16.5} color={theme.muted}>
            {changePeriodText(
              sincePrevious.fromDate,
              valueDate,
              (valueDate ?? '').slice(0, 4),
            )}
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

/**
 * « Investi 13 800 € », then the value as one bar: what was put in, and the
 * result (green) or what was lost (red) (#360, the owner's « Barre »). The
 * pencil opens the invested amount where the owner types it.
 */
function InvestedBar({
  valueCents,
  investedCents,
  onEdit,
}: {
  valueCents: number
  investedCents: number
  onEdit?: () => void
}) {
  const theme = useTheme()
  const gain = valueCents - investedCents
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <T size={16.5} color={theme.muted} style={{ flex: 1 }}>
          Investi
        </T>
        <T size={19} weight={600} tabular>
          {formatWholeEuros(investedCents)}
        </T>
        {onEdit && (
          <RoundKey
            kind="band"
            label="Modifier le montant investi"
            icon={Pencil}
            onPress={onEdit}
          />
        )}
      </View>
      <SplitBar
        label={
          gain >= 0
            ? `Valeur : ${formatCents(investedCents)} investis et ${formatCents(gain)} de résultat`
            : `Valeur : ${formatCents(investedCents)} investis, dont ${formatCents(-gain)} perdus`
        }
        parts={[
          {
            key: 'base',
            value: Math.min(valueCents, investedCents),
            color: mix(theme.muted, theme.card, 0.4),
          },
          {
            key: 'gain',
            value: Math.abs(gain),
            color: gain > 0 ? theme.good : mix(theme.bad, theme.card, 0.6),
          },
        ]}
      />
    </View>
  )
}

/**
 * What the value is made of (#360): what was invested as a bar, the result
 * and the change over one year, then the account's own facts (a PEA's
 * ceiling and 5 years, a compte-titres' dividends). An invested amount not
 * known yet is one sentence and its key, never a dash.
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
  const { contributionsCents, gainCents } = performance
  const known = contributionsCents !== null && gainCents !== null
  const editable = takesInvestedBase(account)
  const edit = editable ? () => openInvested(account.id) : undefined
  const source = known ? investedSourceText(account, performance) : null
  return (
    <Card style={{ padding: 14, gap: 10 }}>
      {known ? (
        <InvestedBar
          valueCents={contributionsCents + gainCents}
          investedCents={contributionsCents}
          onEdit={edit}
        />
      ) : (
        <>
          <Words>
            Montant investi pas encore renseigné : le gain ou la perte
            s’affichera dès qu’il le sera.
          </Words>
          {edit && (
            <Button
              kind="quiet"
              icon={PencilLine}
              label="Renseigner le montant investi"
              onPress={edit}
            />
          )}
        </>
      )}
      {known && (
        <GainFact
          label="Résultat"
          cents={gainCents}
          rate={performance.returnRate}
        />
      )}
      {performance.sinceOneYear && (
        <GainFact
          label="Sur 1 an"
          cents={performance.sinceOneYear.changeCents}
          rate={performance.sinceOneYear.changeRate}
        />
      )}
      {/* Where it is typed, its panel says where it comes from (#413). */}
      {source && !editable && <Words>{source}</Words>}
      {known && performance.linkedAfterValueCents !== 0 && (
        <Words>
          {`${formatCents(Math.abs(performance.linkedAfterValueCents))} ${performance.linkedAfterValueCents > 0 ? 'versés' : 'retirés'} depuis la dernière valeur : ils compteront avec la prochaine.`}
        </Words>
      )}
      {children}
    </Card>
  )
}
