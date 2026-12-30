import { Clock3, Hourglass, Plus, Users } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type {
  SharedBudgetMonthDto,
  SharedLineDto,
  SharedMemberMonthDto,
} from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { Legend } from '#/ui/Legend'
import { SectionTitle } from '#/ui/SectionTitle'
import { SplitBar } from '#/ui/SplitBar'
import { AddPill } from '#/ui/AddPill'
import { T } from '#/ui/T'
import { SharedLine } from './Shared'

/** A member's total, then why it is not the whole month: a clock and the
 * day their statements stop, an hourglass when nothing came yet. */
function MemberTotal({ member }: { member?: SharedMemberMonthDto }) {
  const theme = useTheme()
  const partial = member?.status === 'partial' && member.dataUntil
  const nothing = member?.status === null || member?.status === 'empty'
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T size={16.5} weight={600} tabular>
        {formatWholeEuros(member?.spentCents ?? 0)}
      </T>
      {partial ? (
        <View
          accessibilityLabel={`connu jusqu’au ${Number(partial.slice(8, 10))}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
        >
          <Clock3 size={15} color={theme.muted} />
          <T size={15.5} color={theme.muted} tabular>
            {Number(partial.slice(8, 10))}
          </T>
        </View>
      ) : (
        nothing && (
          <Hourglass
            size={15}
            color={theme.muted}
            accessibilityLabel="rien encore ce mois"
          />
        )
      )}
    </View>
  )
}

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
  const of = (member: 'me' | 'partner') =>
    data.members.find((own) => own.member === member)
  const members = [
    { key: 'me', label: 'Toi', color: theme.chart1 },
    { key: 'partner', label: data.partnerName, color: theme.chart7 },
  ].map((m) => {
    const member = of(m.key as 'me' | 'partner')
    return { ...m, member, cents: member?.spentCents ?? 0 }
  })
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
          joined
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
            amount: <MemberTotal member={m.member} />,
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
