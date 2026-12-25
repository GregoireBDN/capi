import { accountLabel } from '@capi/shared/statements'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** The account a bank export goes to, a pill each (#540). */
export function AccountPills({
  accounts,
  value,
  onChange,
}: {
  accounts: readonly AccountDto[]
  value: string | null
  onChange: (id: string) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Compte"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
    >
      {accounts.map((account) => {
        const chosen = account.id === value
        return (
          <Press
            key={account.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            onPress={() => {
              if (chosen) return
              haptic.choice()
              onChange(account.id)
            }}
            style={{
              minHeight: 44,
              maxWidth: '100%',
              borderRadius: 22,
              paddingHorizontal: 16,
              justifyContent: 'center',
              backgroundColor: chosen
                ? pale(theme.primary, theme.card, theme)
                : theme.control,
            }}
          >
            <T
              size={16.5}
              weight={chosen ? 600 : 400}
              color={chosen ? theme.primary : undefined}
              numberOfLines={1}
            >
              {accountLabel(account, accounts)}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
