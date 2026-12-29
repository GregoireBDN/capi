import { Plus, Users } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { SharedBudgetMonthDto, SharedLineDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { Legend } from '#/ui/Legend'
import { SectionTitle } from '#/ui/SectionTitle'
import { SplitBar } from '#/ui/SplitBar'
import { AddPill } from '#/ui/AddPill'
import { SharedLine } from './Shared'

/**
 * A shared budget as a whole (#562, a page since #1267), in the Budget
 * page's own shape: what is left for both as the big figure, one bar in two
 * colours (the user blue, the other violet) with each one's total, then its
 * lines. A line opens its panel.
 */
export function SharedBudget({
  data,
  onOpenLine,
  onAddLine,
}: {
  data: SharedBudgetMonthDto
  onOpenLine: (line: SharedLineDto) => void
  onAddLine: () => void
}) {
  const theme = useTheme()
  if (data.lines.length === 0)
    return (
      <EmptyState icon={Users} title="Pas encore de ligne">
        <Button icon={Plus} label="Ajouter une ligne" onPress={onAddLine} />
      </EmptyState>
    )
  const spent = (member: 'me' | 'partner') =>
    data.members.find((own) => own.member === member)?.spentCents ?? 0
  const members = [
    { key: 'me', label: 'Toi', cents: spent('me'), color: theme.chart1 },
    {
      key: 'partner',
      label: data.partnerName,
      cents: spent('partner'),
      color: theme.chart7,
    },
  ]
  const { totals } = data
  const over = totals.remainingCents < 0
  return (
    <>
      <BigFigure
        label={over ? 'Dépassement à deux' : 'Reste à deux'}
        value={formatWholeEuros(Math.abs(totals.remainingCents))}
        tone={over ? 'bad' : 'plain'}
      >
        <SplitBar
          height={16}
          total={Math.max(totals.targetCents, 1)}
          label={`${members.map((m) => `${m.label} ${formatWholeEuros(m.cents)}`).join(', ')}, sur ${formatWholeEuros(totals.targetCents)}`}
          parts={members.map((m) => ({
            key: m.key,
            value: Math.max(m.cents, 0),
            color: m.color,
          }))}
        />
        <Legend
          items={members.map((m) => ({
            label: m.label,
            color: m.color,
            amount: formatWholeEuros(m.cents),
          }))}
        />
      </BigFigure>
      <View style={{ gap: 11 }}>
        <SectionTitle
          end={<AddPill label="Ajouter une ligne" onPress={onAddLine} />}
        >
          Lignes
        </SectionTitle>
        {data.lines.map((line) => (
          <SharedLine
            key={line.id}
            line={line}
            data={data}
            onOpen={() => onOpenLine(line)}
          />
        ))}
      </View>
    </>
  )
}
