import {
  CalendarDays,
  Clock,
  Landmark,
  PencilLine,
  Tag,
} from 'lucide-react-native'
import { View } from 'react-native'
import { parseEurosToCents } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { NAME_MAX, planFigures } from '@capi/shared/new-subscription'
import type { NewSubscription } from '@capi/shared/new-subscription'
import { formatDayMonth } from '@capi/shared/recurring'
import type { RecurringItemDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { AmountBox } from '#/operations/AmountBox'
import { Card } from '#/ui/Card'
import { SettingRow, TextRow, ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { cadenceOf, RHYTHMS } from './choices'
import type { Choices, Page } from './choices'

/**
 * The form of « Nouvel abonnement »: its name and price typed in place,
 * a row per choice, then what it costs a year and its next charge.
 */
export function PlanForm({
  draft,
  item,
  choices,
  today,
  error,
  onChange,
  onOpen,
}: {
  draft: NewSubscription
  /** The item whose plan changes; null adds one. */
  item: RecurringItemDto | null
  choices: Choices
  today: string
  error: string | null
  onChange: (patch: Partial<NewSubscription>) => void
  onOpen: (page: Page) => void
}) {
  const theme = useTheme()
  const changing = item !== null
  const rhythm = cadenceOf(draft)
  const amountCents = parseEurosToCents(draft.amount) ?? 0
  const figures =
    amountCents > 0
      ? planFigures({
          rhythm,
          amountCents,
          termMonths: draft.termMonths,
          from: draft.startsOn,
          today,
        })
      : null
  return (
    <>
      <T size={22} weight={600} accessibilityRole="header">
        {changing ? 'Changer d’offre' : 'Nouvel abonnement'}
      </T>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <TextRow
          icon={PencilLine}
          color={theme.chart1}
          label="Nom"
          value={draft.name}
          maxLength={NAME_MAX}
          onChange={(name) => onChange({ name })}
        />
        <SettingRow icon={Tag} color={theme.chart7}>
          <T size={18} style={{ flex: 1 }}>
            Prix
          </T>
          <AmountBox
            label={`Prix par ${rhythm === 'weekly' ? 'semaine' : 'mois'}`}
            value={draft.amount}
            placeholder="0,00"
            onChange={(amount) => onChange({ amount })}
          />
        </SettingRow>
        <ValueRow
          icon={Clock}
          color={theme.chart4}
          label="Rythme"
          value={RHYTHMS[rhythm]}
          onPress={() => onOpen('rhythm')}
        />
        <ValueRow
          icon={CalendarDays}
          color={theme.chart2}
          label={changing ? 'À partir du' : 'Premier prélèvement'}
          value={formatDayMonth(draft.startsOn, today)}
          onPress={() => onOpen('day')}
        />
        {!changing && (
          <>
            <ValueRow
              icon={Landmark}
              color={theme.chart1}
              label="Compte"
              value={choices.account?.name ?? 'Aucun'}
              onPress={() => onOpen('account')}
            />
            <ValueRow
              icon={
                choices.category ? categoryIcon(choices.category.icon) : Tag
              }
              color={choices.category?.color ?? theme.muted}
              label="Catégorie"
              value={choices.category?.name ?? 'Aucune'}
              onPress={() => onOpen('category')}
            />
          </>
        )}
      </Card>
      {figures && (
        <View accessible style={{ gap: 2 }}>
          <T size={16.5} color={theme.muted} tabular>
            {`${formatCents(figures.yearlyCents)} par an · prochain le ${formatDayMonth(figures.nextOn, today)}`}
          </T>
          {item && amountCents !== item.typicalAmountCents && (
            <T size={16.5} color={theme.muted} tabular>
              {`Avant ${formatCents(item.typicalAmountCents)}`}
            </T>
          )}
        </View>
      )}
      {error && (
        <T size={16} color={theme.destructive}>
          {error}
        </T>
      )}
    </>
  )
}
