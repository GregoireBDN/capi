import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { UsersRound } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { SharedBudgetMonthDto, SharedLineDto } from '#/api/types.gen'
import { AddPill } from '#/budget/AddPill'
import { Block, LeftOf, Over } from '#/budget/Block'
import { useBudgetMonth } from '#/budget/month'
import { SharedLine } from '#/budget/Shared'
import { shortAmount } from '@capi/shared/budget'
import { categoryIcon } from '#/lib/icons'
import { sharedMonthQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { PersonDisc } from '#/owed/PersonDisc'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Legend } from '#/ui/Legend'
import { Meter } from '#/ui/Meter'
import { SectionTitle } from '#/ui/SectionTitle'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'

const BACK = { label: 'Budget', href: '/budget' } as const
const nothing = () => {}

/** PROTOTYPE (#1267): three directions for « Avec … », `?v=a|b|c`. */
export default function SharedBudgetPage() {
  const { id, v = 'a' } = useLocalSearchParams<{ id: string; v?: string }>()
  const month = useBudgetMonth()
  const read = useQuery(sharedMonthQuery(id, month))
  const data = read.data
  if (!data) return <Screen>{null}</Screen>
  return (
    <Screen>
      <PageHeader
        title={`Avec ${data.partnerName}`}
        icon={UsersRound}
        back={BACK}
      />
      {v === 'a' && <Whole data={data} />}
      {v === 'b' && <Each data={data} />}
      {v === 'c' && <TwoBars data={data} />}
      <Button kind="quiet" label="Quitter le budget commun" onPress={nothing} />
    </Screen>
  )
}

function useMembers(data: SharedBudgetMonthDto) {
  const theme = useTheme()
  const me = data.members.find((m) => m.member === 'me')
  const partner = data.members.find((m) => m.member === 'partner')
  return [
    { key: 'me', name: 'Toi', who: me?.name ?? 'Toi', cents: me?.spentCents ?? 0, color: theme.chart1 },
    { key: 'partner', name: data.partnerName, who: data.partnerName, cents: partner?.spentCents ?? 0, color: theme.chart7 },
  ]
}

function Lines({ data, children }: { data: SharedBudgetMonthDto; children?: (line: SharedLineDto) => React.ReactNode }) {
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle end={<AddPill label="Ajouter une ligne" onPress={nothing} />}>
        Lignes
      </SectionTitle>
      {data.lines.map((line) =>
        children ? children(line) : (
          <SharedLine key={line.id} line={line} data={data} onOpen={nothing} />
        ),
      )}
    </View>
  )
}

/** A · the Budget page's own shape: one figure, one bar, the lines. */
function Whole({ data }: { data: SharedBudgetMonthDto }) {
  const members = useMembers(data)
  const over = data.totals.remainingCents < 0
  return (
    <>
      <BigFigure
        label={over ? 'Dépassement à deux' : 'Reste à deux'}
        value={formatWholeEuros(Math.abs(data.totals.remainingCents))}
        tone={over ? 'bad' : 'plain'}
      >
        <SplitBar
          height={16}
          total={Math.max(data.totals.targetCents, 1)}
          parts={members.map((m) => ({ key: m.key, value: Math.max(m.cents, 0), color: m.color }))}
        />
        <Legend
          items={members.map((m) => ({ label: m.name, color: m.color, amount: formatWholeEuros(m.cents) }))}
        />
      </BigFigure>
      <Lines data={data} />
    </>
  )
}

/** B · who paid what first: one card each, then what is left for both. */
function Each({ data }: { data: SharedBudgetMonthDto }) {
  const theme = useTheme()
  const members = useMembers(data)
  const paid = members.reduce((sum, m) => sum + Math.max(m.cents, 0), 0)
  const over = data.totals.remainingCents < 0
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 11 }}>
        {members.map((m) => (
          <Card key={m.key} style={{ flex: 1, borderRadius: 30, padding: 16, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <PersonDisc name={m.who} size={36} />
              <T weight={600} numberOfLines={1} style={{ flex: 1 }}>
                {m.name}
              </T>
            </View>
            <T size={38} weight="figure" tabular numberOfLines={1}>
              {formatWholeEuros(m.cents)}
            </T>
            <Meter height={7} value={Math.max(m.cents, 0)} max={Math.max(paid, 1)} color={m.color} />
          </Card>
        ))}
      </View>
      <Card style={{ borderRadius: 30, minHeight: 60, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center' }}>
        <T color={theme.muted} style={{ flex: 1 }}>
          {over ? 'Dépassement à deux' : 'Reste à deux'}
        </T>
        <T weight={700} tabular color={over ? theme.bad : undefined}>
          {formatWholeEuros(Math.abs(data.totals.remainingCents))}
          <T size={15.5} color={theme.muted} tabular>
            {' / '}
            {formatWholeEuros(data.totals.targetCents)}
          </T>
        </T>
      </Card>
      <Lines data={data} />
    </>
  )
}

/** C · each line says who is ahead: one bar each, no summary to read. */
function TwoBars({ data }: { data: SharedBudgetMonthDto }) {
  const theme = useTheme()
  const over = data.totals.remainingCents < 0
  return (
    <>
      <BigFigure
        size="card"
        label={over ? 'Dépassement à deux' : 'Reste à deux'}
        value={formatWholeEuros(Math.abs(data.totals.remainingCents))}
        tone={over ? 'bad' : 'plain'}
      />
      <Lines data={data}>
        {(line) => {
          const most = Math.max(line.meCents, line.partnerCents, line.targetCents / 2, 1)
          const rows = [
            { name: 'Toi', cents: line.meCents, color: theme.chart1 },
            { name: data.partnerName, cents: line.partnerCents, color: theme.chart7 },
          ]
          return (
            <Block
              key={line.id}
              icon={categoryIcon(line.icon)}
              color={line.color}
              name={line.name}
              label={line.name}
              end={
                line.remainingCents < 0 ? (
                  <Over amount={shortAmount(line.remainingCents)} />
                ) : (
                  <LeftOf left={shortAmount(line.remainingCents)} of={shortAmount(line.targetCents)} wide />
                )
              }
              bar={null}
              onPress={nothing}
            >
              <View style={{ gap: 8, paddingLeft: 48 }}>
                {rows.map((row) => (
                  <View key={row.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <T size={16.5} color={theme.muted} numberOfLines={1} style={{ width: 44 }}>
                      {row.name}
                    </T>
                    <View style={{ flex: 1 }}>
                      <Meter height={7} value={Math.max(row.cents, 0)} max={most} color={row.color} />
                    </View>
                    <T size={16.5} weight={600} tabular style={{ minWidth: 52, textAlign: 'right' }}>
                      {formatWholeEuros(row.cents)}
                    </T>
                  </View>
                ))}
              </View>
            </Block>
          )
        }}
      </Lines>
    </>
  )
}
