import { cn } from '@capi/ui'
import type { AccountDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'

/** What a payment card draws on: a current account, meal vouchers, a gift card. */
const CARD_TYPES = new Set<AccountDto['type']>([
  'checking',
  'meal_voucher',
  'gift_card',
])

/** The accounts a card can pay from: open ones a card draws on. */
export function cardAccounts(accounts: readonly AccountDto[]): AccountDto[] {
  return accounts.filter(
    (account) => account.archivedAt === null && CARD_TYPES.has(account.type),
  )
}

/**
 * Which account a card pays from (#1018), one tap: a pill per open
 * account, its type's icon and its name, the chosen one filled; one row
 * that scrolls sideways when they do not fit (`wrap` lets them wrap).
 */
export function AccountChoice({
  label,
  accounts,
  value,
  onChange,
  disabled = false,
  wrap = false,
}: {
  /** Accessible name of the group (« Compte de la carte Visa »). */
  label: string
  accounts: readonly AccountDto[]
  value: string | null
  onChange: (accountId: string) => void
  disabled?: boolean
  wrap?: boolean
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'flex gap-2',
        wrap
          ? 'flex-wrap'
          : '-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
      )}
    >
      {accounts.map((account) => {
        const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[account.type]
        const chosen = account.id === value
        return (
          <button
            key={account.id}
            type="button"
            role="radio"
            aria-checked={chosen}
            disabled={disabled}
            onClick={() => onChange(account.id)}
            style={chosen ? undefined : { color }}
            className={cn(
              'focus-visible:ring-ring/50 inline-flex min-h-11 max-w-full shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium outline-none focus-visible:ring-[3px] disabled:opacity-50',
              chosen
                ? 'bg-primary text-primary-foreground'
                : 'bg-glass-fill hover:bg-muted',
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            <span
              className={cn('truncate', chosen ? undefined : 'text-foreground')}
            >
              {account.name}
            </span>
          </button>
        )
      })}
    </div>
  )
}
