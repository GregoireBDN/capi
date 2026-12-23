import { Check } from 'lucide-react-native'
import { ScrollView, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { formatCents } from '@capi/shared/money'
import { pale, useTheme } from '#/lib/theme'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Card } from './Card'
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
      <Card style={{ padding: 7, gap: 3 }}>
        {accounts.map((account) => {
          const { icon, tone } = ACCOUNT_ICONS[account.type]
          const chosen = account.id === draft.accountId
          return (
            <Press
              key={account.id}
              sink={0.98}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              onPress={() => {
                if (!chosen) haptic.choice()
                onChange({ accountId: account.id })
              }}
              style={{
                height: 54,
                borderRadius: 20,
                paddingHorizontal: 11,
                gap: 14,
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: chosen
                  ? pale(theme.primary, theme.panelCard, theme)
                  : 'transparent',
              }}
            >
              <Disc
                icon={icon}
                color={theme[tone] as string}
                base={theme.panelCard}
              />
              <T
                size={17}
                weight={chosen ? 600 : 400}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {account.name}
              </T>
              {chosen ? (
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: theme.primary,
                  }}
                >
                  <Check size={16} color={theme.onPrimary} strokeWidth={3} />
                </View>
              ) : (
                account.balanceCents !== null && (
                  <T size={14} tabular color={theme.panelMuted}>
                    {formatCents(account.balanceCents)}
                  </T>
                )
              )}
            </Press>
          )
        })}
      </Card>
    </ScrollView>
  )
}
