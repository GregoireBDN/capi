import {
  monthEnds,
  pickAccounts,
  worthCurve,
  worthPointLabel,
} from '@capi/shared/dashboard'
import type { WorthPeriod } from '@capi/shared/dashboard'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { keepWorthYears, worthYears } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { historyQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'
import { openEditor, openPage } from './open'
import { Loading, Quiet } from './Quiet'

/**
 * « Patrimoine »: today's net worth and what the period gained, the month
 * ends as a curve a finger reads, and « 1 an · 3 ans · 10 ans » under it,
 * remembered on the phone. On chosen accounts, « n comptes » under the title
 * and every figure is those accounts' own.
 */
export function NetWorthSection({
  overview,
  widget,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
}) {
  const history = useQuery(historyQuery)
  const [picked, setPicked] = useState(worthYears() as WorthPeriod)
  const [active, setActive] = useState<number | null>(null)
  const accounts =
    widget.accountIds === null
      ? null
      : pickAccounts(overview.accounts, widget.accountIds)
  const title = (
    <SectionTitle
      note={accounts ? plural(accounts.length, 'compte') : undefined}
      onOpen={() => openPage('/accounts')}
    >
      Patrimoine
    </SectionTitle>
  )
  if (accounts?.length === 0)
    return (
      <View style={{ gap: 6 }}>
        {title}
        <Quiet onChoose={() => openEditor(widget.type)}>Aucun compte</Quiet>
      </View>
    )
  const total = accounts
    ? accounts.reduce((sum, account) => sum + (account.balanceCents ?? 0), 0)
    : overview.netWorth.totalCents
  const ends = monthEnds(
    history.data?.months ?? [],
    accounts && new Set(accounts.map((account) => account.id)),
  )
  const { periods, period, points } = worthCurve(ends, total, picked)
  const shown = points[active ?? points.length - 1] ?? points[points.length - 1]
  const gain = points.length > 1 ? shown.cents - points[0].cents : null
  return (
    <View style={{ gap: 8 }}>
      {title}
      <BigFigure
        value={formatWholeEuros(shown.cents)}
        aside={<WorthAside gain={gain} label={worthPointLabel(shown)} />}
      />
      {history.isPending ? (
        <Loading />
      ) : (
        points.length > 2 && (
          <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
            <TouchCurve
              label="Patrimoine en fin de mois"
              points={points.map((point) => ({
                cents: point.cents,
                label: worthPointLabel(point),
              }))}
              active={active}
              onActive={setActive}
            />
          </Card>
        )
      )}
      {points.length > 2 && periods.length > 1 && (
        <PeriodKeys
          periods={periods}
          period={period}
          onPick={(years) => {
            setPicked(years)
            setActive(null)
            keepWorthYears(years)
          }}
        />
      )}
    </View>
  )
}

/** « 1 an · 3 ans · 10 ans », the picked one on a solid blue pill. */
function PeriodKeys({
  periods,
  period,
  onPick,
}: {
  periods: WorthPeriod[]
  period: WorthPeriod
  onPick: (years: WorthPeriod) => void
}) {
  const theme = useTheme()
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row' }}>
      {periods.map((years) => {
        const picked = years === period
        return (
          <Press
            key={years}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            onPress={() => {
              if (picked) return
              haptic.choice()
              onPick(years)
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <View
              style={{
                borderRadius: 18,
                paddingHorizontal: 15,
                paddingVertical: 6,
                backgroundColor: picked ? theme.primary : 'transparent',
              }}
            >
              <T
                size={16.5}
                weight={600}
                color={picked ? theme.onPrimary : theme.muted}
              >
                {years === 1 ? '1 an' : `${years} ans`}
              </T>
            </View>
          </Press>
        )
      })}
    </View>
  )
}

/** What the period gained up to the point shown, and that point's date. */
function WorthAside({ gain, label }: { gain: number | null; label: string }) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'flex-end' }}>
      {gain !== null && (
        <T weight={600} tabular color={gain >= 0 ? theme.good : theme.bad}>
          {formatSignedWholeEuros(gain)}
        </T>
      )}
      <T size={16.5} weight={500} color={theme.muted}>
        {label}
      </T>
    </View>
  )
}
