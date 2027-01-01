import type { AccountDto } from '#/api/types.gen'
import { BankDisc } from '#/components/bank-connections'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { SubscriptionMark } from './SubscriptionMark'

/** The account paying a row, as its badge draws it. */
export type PayingAccount = Pick<AccountDto, 'name' | 'type' | 'institution'>

/**
 * A row's mark wearing the bank of the account that pays it (#1972, the
 * owner's choice), on its corner; without `account`, the mark alone.
 */
export function PaidByMark({
  name,
  icon,
  color,
  account,
}: {
  name: string
  icon: string | null
  color: string
  account?: PayingAccount
}) {
  const mark = <SubscriptionMark name={name} icon={icon} color={color} />
  if (!account) return mark
  return (
    <span className="relative">
      {mark}
      <span
        data-slot="paid-by"
        className="bg-card absolute -right-[9px] -bottom-[7px] rounded-full p-[2px]"
      >
        <BankDisc
          name={account.institution ?? ''}
          icon={ACCOUNT_TYPE_ICONS[account.type].icon}
          size={20}
        />
      </span>
    </span>
  )
}
