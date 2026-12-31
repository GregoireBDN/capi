import { useState } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { formatMonth, shiftMonth } from '@capi/shared/calendar'
import { monthShort, monthsOf } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Legend } from '#/ui/Legend'
import { TouchBars } from '#/ui/TouchBars'
import { TouchCurve } from '#/ui/TouchCurve'
import { YearCalendar } from '#/ui/YearCalendar'
import { askMonth } from '#/ui/ask-month'
import { MonthBar } from '#/ui/Months'
import { InHeader } from '#/ui/TurnLine'
import { Shown } from './Frame'

/** Made-up figures, in euros. */
const WORTH = [18_200, 18_900, 18_400, 19_700, 20_300, 20_100, 21_400, 22_050]
const SPENT = [
  1_420, 1_610, 1_380, 1_905, 1_540, 1_720, 2_310, 1_980, 1_460, 1_590, 1_640,
  890,
]
const NET = [380, 190, -240, 520, -90, 410]
const NOW = '2026-12'
const HUNDRED = 100

export function Curves() {
  const theme = useTheme()
  const [point, setPoint] = useState<number | null>(null)
  const [month, setMonth] = useState<number | null>(null)
  const [net, setNet] = useState<number | null>(null)
  const points = WORTH.map((euros, i) => ({
    cents: euros * HUNDRED,
    label: formatMonth(shiftMonth(NOW, i - WORTH.length + 1)),
  }))
  const shown = points[point ?? points.length - 1]
  const months = monthsOf(2026)
  const at = month ?? months.length - 1
  return (
    <>
      <Shown title="Courbe">
        <BigFigure label={shown.label} value={formatWholeEuros(shown.cents)} />
        <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
          <TouchCurve
            label="Patrimoine"
            points={points}
            active={point}
            onActive={setPoint}
          />
        </Card>
      </Shown>
      <Shown title="Courbe et montant investi">
        <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
          <TouchCurve
            label="Valeur et montant investi"
            points={points}
            active={point}
            onActive={setPoint}
            under={{
              cents: WORTH.map((_, i) => (17_500 + i * 400) * HUNDRED),
              color: theme.chart2,
            }}
          />
        </Card>
      </Shown>
      <Shown title="Barres">
        <Card style={{ padding: 16, gap: 14 }}>
          <Legend
            items={[
              {
                label: formatMonth(months[at]),
                color: theme.expense,
                marker: 'out',
                amount: formatWholeEuros(SPENT[at] * HUNDRED),
              },
            ]}
          />
          <TouchBars
            label="Dépenses par mois"
            active={month}
            onActive={setMonth}
            columns={months.map((own, i) => ({
              key: own,
              short: monthShort(own),
              label: `${formatMonth(own)}, ${formatWholeEuros(SPENT[i] * HUNDRED)}`,
              bars: [{ cents: SPENT[i] * HUNDRED, color: theme.expense }],
              unfinished: own === NOW,
            }))}
          />
        </Card>
      </Shown>
      <Shown title="Sous la ligne">
        <Card style={{ padding: 16, gap: 14 }}>
          <Legend
            items={[
              {
                label: 'Épargné',
                color: theme.savings,
                amount: formatSignedWholeEuros(
                  NET[net ?? NET.length - 1] * HUNDRED,
                ),
              },
            ]}
          />
          <TouchBars
            label="Épargné par mois"
            active={net}
            onActive={setNet}
            columns={NET.map((euros, i) => {
              const own = shiftMonth(NOW, i - NET.length + 1)
              return {
                key: own,
                short: monthShort(own),
                label: `${formatMonth(own)}, ${formatSignedWholeEuros(euros * HUNDRED)}`,
                bars: [
                  {
                    cents: euros * HUNDRED,
                    color: euros < 0 ? theme.over : theme.savings,
                  },
                ],
              }
            })}
          />
        </Card>
      </Shown>
    </>
  )
}

const MARKS = ['done', 'done', 'warning', 'waiting', 'add'] as const

export function Calendars() {
  const theme = useTheme()
  const [month, setMonth] = useState(NOW)
  const [chosen, setChosen] = useState<string | null>(null)
  return (
    <>
      <Shown title="Mois">
        <MonthBar
          month={month}
          max={NOW}
          onChange={setMonth}
          onOpen={() =>
            askMonth({
              month,
              current: NOW,
              max: NOW,
              firstYear: 2024,
              withData: new Set([
                ...monthsOf(2025).slice(3),
                ...monthsOf(2026),
              ]),
              onPick: setMonth,
              onYear: () => haptic.done(),
            })
          }
        />
      </Shown>
      <Shown title="Mois, dans l’en-tête">
        <InHeader.Provider value="keys">
          <MonthBar
            month={month}
            max={NOW}
            onChange={setMonth}
            onOpen={() =>
              askMonth({
                month,
                current: NOW,
                max: NOW,
                firstYear: 2024,
                withData: new Set([
                  ...monthsOf(2025).slice(3),
                  ...monthsOf(2026),
                ]),
                onPick: setMonth,
                onYear: () => haptic.done(),
              })
            }
          />
        </InHeader.Provider>
      </Shown>
      <Shown title="Année en anneaux">
        <YearCalendar
          ringTotal={2_400}
          months={monthsOf(2026).map((own, i) => ({
            month: own,
            label: `${formatMonth(own)} : ${SPENT[i]} €`,
            amount: formatWholeEuros(SPENT[i] * HUNDRED),
            ring: [{ value: SPENT[i], color: theme.expense }],
            current: own === NOW,
            chosen: own === chosen,
            onPress: () => setChosen(own),
          }))}
        />
      </Shown>
      <Shown title="Signes">
        <View>
          <YearCalendar
            ringTotal={HUNDRED}
            months={monthsOf(2027).map((own, i) => ({
              month: own,
              label: formatMonth(own),
              empty: i >= MARKS.length,
              mark: MARKS[i],
              ring: [
                { value: 45, color: theme.chart1 },
                { value: 30, color: theme.chart3 },
              ],
            }))}
          />
        </View>
      </Shown>
    </>
  )
}
