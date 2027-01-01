import { View } from 'react-native'
import type { AccountDto, RecurringItemDto } from '#/api/types.gen'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { BankDisc } from '#/ui/BankDisc'
import { Mark } from './Mark'

/** The account paying a row, as its badge draws it. */
export type PayingAccount = Pick<AccountDto, 'name' | 'type' | 'institution'>

/**
 * A row's mark wearing the bank of the account that pays it (#1972, the
 * owner's choice), on its corner; without `account`, the mark alone. The
 * web's is in `PaidByMark`.
 */
export function PaidByMark({
  item,
  color,
  account,
}: {
  item: Pick<RecurringItemDto, 'name' | 'icon'>
  color: string
  account?: PayingAccount
}) {
  const theme = useTheme()
  const mark = <Mark item={item} color={color} />
  if (!account) return mark
  return (
    <View>
      {mark}
      <View
        style={{
          position: 'absolute',
          right: -9,
          bottom: -7,
          padding: 2,
          borderRadius: 12,
          backgroundColor: theme.card,
        }}
      >
        <BankDisc
          name={account.institution ?? ''}
          icon={ACCOUNT_ICONS[account.type].icon}
          size={20}
        />
      </View>
    </View>
  )
}
