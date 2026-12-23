import { useQuery } from '@tanstack/react-query'
import { ArrowUp } from 'lucide-react-native'
import { View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import { formatWholeEuros } from '@capi/shared/money'
import { budgetsQuery } from '#/lib/queries'
import { ink, mix, useTheme } from '#/lib/theme'
import type { DashboardWidgetDto, EnvelopeDto } from '#/api/types.gen'
import { MeterBackdrop } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/** « Budgets suivis »: a tap on one notes an expense in it. */
export function BudgetsSection({
  widget,
  onAdd,
}: {
  widget: DashboardWidgetDto
  onAdd: (categoryId: string) => void
}) {
  const chosen = widget.categoryIds ?? null
  const { data } = useQuery(budgetsQuery(chosen !== null))
  const lines = !data
    ? []
    : chosen === null
      ? data.items
      : chosen.flatMap(
          (id) => data.items.find((line) => line.categoryId === id) ?? [],
        )
  if (lines.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Budgets suivis</SectionTitle>
      {lines.map((line) => (
        <BudgetRow
          key={line.categoryId}
          line={line}
          onPress={() => onAdd(line.categoryId)}
        />
      ))}
    </View>
  )
}

function BudgetRow({
  line,
  onPress,
}: {
  line: EnvelopeDto
  onPress: () => void
}) {
  const theme = useTheme()
  const over = line.remainingCents < 0
  const tone = line.color ?? theme.primary
  const Icon = categoryIcon(line.icon)
  return (
    <Press
      sink={0.975}
      onPress={onPress}
      accessibilityLabel={`${line.name}, ${over ? 'dépassé de' : 'reste'} ${formatWholeEuros(Math.abs(line.remainingCents))}, ajouter une dépense`}
      style={{
        minHeight: 65,
        borderRadius: 30,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 30,
          overflow: 'hidden',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 11,
          paddingLeft: 11,
          paddingRight: 19,
        }}
      >
        {/* It glides to its new level after an expense. */}
        <MeterBackdrop
          radius={30}
          value={over ? 1 : line.remainingCents}
          max={over ? 1 : line.targetCents}
          color={over ? theme.over : tone}
        />
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: mix(tone, theme.card, 0.12),
          }}
        >
          <Icon size={17} color={ink(tone, theme)} />
        </View>
        <T weight={600} numberOfLines={1} style={{ flex: 1 }}>
          {line.name}
        </T>
        {over && <ArrowUp size={16} color={theme.foreground} strokeWidth={3} />}
        <T
          weight={700}
          tabular
          color={!over && line.aheadOfPace ? theme.amber : undefined}
        >
          {formatWholeEuros(Math.abs(line.remainingCents))}
        </T>
      </View>
    </Press>
  )
}
