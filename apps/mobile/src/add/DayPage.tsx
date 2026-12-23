import { ScrollView } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { T } from '#/ui/T'
import type { Draft } from './draft'
import { Recap } from './Recap'
import { WeekCard } from './WeekCard'

export function DayPage({
  draft,
  category,
  accounts,
  today,
  onChange,
}: {
  draft: Draft
  category: CategoryDto | undefined
  accounts: AccountDto[]
  today: string
  onChange: (change: Partial<Draft>) => void
}) {
  const theme = useTheme()
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 18,
        paddingTop: 34,
        paddingBottom: 130,
        gap: 16,
      }}
    >
      <Recap draft={draft} category={category} />
      <WeekCard
        value={draft.date}
        today={today}
        onChange={(date) => onChange({ date })}
      />
      <T size={16} weight={600} style={{ paddingLeft: 6, marginBottom: -8 }}>
        Payé par
      </T>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={draft.accountId}
          onChange={(accountId) => onChange({ accountId })}
          options={accounts.map(({ id, name, type, balanceCents }) => {
            const { icon, tone } = ACCOUNT_ICONS[type]
            return {
              value: id,
              label: name,
              icon,
              color: theme[tone],
              cents: balanceCents,
            }
          })}
        />
      </Card>
    </ScrollView>
  )
}
