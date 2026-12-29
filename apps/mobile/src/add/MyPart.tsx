import { Repeat, User } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { centsToInput } from '@capi/shared/amounts'
import { billSlices } from '@capi/shared/figure-bar'
import {
  monthDayLabel,
  nextMonthDay,
  repeatDayOf,
} from '@capi/shared/monthly-charges'
import { formatBudgetAmount } from '@capi/shared/money'
import { pastTheBill } from '@capi/shared/my-part'
import { Wrong } from '#/amount/FigureBar'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyFigure } from '#/amount/MoneyFigure'
import { MoneyPage } from '#/amount/MoneyPage'
import { SliceBar } from '#/amount/SliceBar'
import { shortDay } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { SwitchRow } from '#/ui/SettingRow'
import type { Draft } from './draft'
import { HowMany } from './HowMany'

/**
 * « Ma part » of what someone else paid (#1270, #1691): a money card with my
 * part as its big figure, typed over, and the bill cut into as many slices
 * as people; under it « On était combien ? », then « Chaque mois » (#1027).
 */
export function MyPart({
  draft,
  payer,
  billCents,
  mine,
  dock,
  onChange,
  onBack,
}: {
  draft: Draft
  payer: string
  billCents: number
  /** My part in cents, as counted or typed. */
  mine: number
  /** Its one key, at the foot: a `SaveDock`. */
  dock: ReactNode
  onChange: (change: Partial<Draft>) => void
  onBack: () => void
}) {
  const theme = useTheme()
  const { partPeople: people, date } = draft
  const text =
    people === null ? draft.partTyped : mine > 0 ? centsToInput(mine) : ''
  return (
    <View style={{ flex: 1 }}>
      <MoneyPage foot={110}>
        <MoneyCard
          badge={{ icon: User, color: theme.chart2 }}
          name="Ma part"
          onBack={onBack}
        >
          <MoneyFigure
            label="Ma part"
            value={text}
            error={mine > billCents}
            onChange={(partTyped) => onChange({ partPeople: null, partTyped })}
          />
          <View style={{ marginBottom: 6 }}>
            {mine > billCents ? (
              <Wrong>{pastTheBill(billCents)}</Wrong>
            ) : (
              <SliceBar
                slices={billSlices({
                  billCents,
                  mineCents: mine,
                  people,
                  me: 'Toi',
                  payer,
                })}
                color={theme.chart2}
                label={`Ta part, ${formatBudgetAmount(mine)} sur ${formatBudgetAmount(billCents)}`}
              />
            )}
          </View>
        </MoneyCard>
        <HowMany
          value={people}
          onChange={(partPeople) => onChange({ partPeople })}
        />
        <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
          <SwitchRow
            icon={Repeat}
            color={theme.chart7}
            label={
              draft.monthly
                ? `Chaque mois, ${monthDayLabel(repeatDayOf(date))}`
                : 'Chaque mois'
            }
            value={draft.monthly}
            onChange={(monthly) => onChange({ monthly })}
          />
          {draft.monthly && (
            <View style={{ paddingBottom: 10 }}>
              <ChoiceTiles
                value={draft.startsNext ? 'next' : 'this'}
                onChange={(from) => onChange({ startsNext: from === 'next' })}
                options={[
                  { value: 'this', label: `Dès le ${shortDay(date)}` },
                  {
                    value: 'next',
                    label: `Dès le ${shortDay(nextMonthDay(date))}`,
                  },
                ]}
              />
            </View>
          )}
        </Card>
      </MoneyPage>
      {dock}
    </View>
  )
}
