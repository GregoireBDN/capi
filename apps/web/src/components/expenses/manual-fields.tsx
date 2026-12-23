import { maskAmount } from '@capi/ui/lib/discreet'
import { OptionRow, SplitBar, cn } from '@capi/ui'
import { UserRoundIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountDto, TransactionDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { formatCents } from '@capi/shared/money'

/**
 * Quick-entry fields of `ManualTransactionSheet` (#196, #245): chips and
 * tiles a thumb can tap instead of a field to type in or a list to scroll
 * through.
 */

/**
 * « Payé avec » (#398, redrawn #1246 « Lignes blanches »): a white card, one
 * row per account, its type's badge, its name and its balance on the right;
 * the chosen one a pale tint with a blue check. `children` ends the choice
 * (« Quelqu’un d’autre », #398).
 */
export function AccountRows({
  labelId,
  accounts,
  value,
  onChange,
  first,
  children,
}: {
  labelId: string
  accounts: readonly Pick<AccountDto, 'id' | 'name' | 'type' | 'balanceCents'>[]
  value: string
  onChange: (accountId: string) => void
  /** Above the accounts. */
  first?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="card-surface rounded-card overflow-hidden py-1.5">
      <div role="radiogroup" aria-labelledby={labelId} className="space-y-1">
        {first}
        {accounts.map((account) => {
          const { icon: Icon, className } = ACCOUNT_TYPE_ICONS[account.type]
          return (
            <OptionRow
              key={account.id}
              tone="tint"
              selected={account.id === value}
              leading={
                <span
                  className={cn(
                    'flex size-[36px] shrink-0 items-center justify-center rounded-full',
                    className,
                  )}
                >
                  <Icon aria-hidden className="size-[18px]" />
                </span>
              }
              label={account.name}
              trailing={
                account.balanceCents === null ||
                account.id === value ? undefined : (
                  <span className="text-muted-foreground shrink-0 text-[14px] tabular-nums">
                    {formatCents(account.balanceCents)}
                  </span>
                )
              }
              onClick={() => onChange(account.id)}
            />
          )
        })}
        {children}
      </div>
    </div>
  )
}

/**
 * The meal-voucher card's day (#298): a bar of the 25 € cap with what is
 * already paid that day, then this payment (red when it goes over), and
 * what is left after it, or the most the card can still pay.
 */
export function VoucherDayGauge({
  capCents,
  paidCents,
  amountCents,
  when,
  title,
}: {
  capCents: number
  paidCents: number
  amountCents: number
  /** « aujourd’hui », « hier », « le 12 nov. 2026 ». */
  when?: string
  /** Replaces « Plafond 25 € · when » (a gift card's « Sur la carte », #941). */
  title?: string
}) {
  const left = Math.max(0, capCents - paidCents)
  const over = amountCents > left
  const euros = (cents: number) =>
    maskAmount(euroFormat.format(cents / 100).replace(/[,.]00(?=\s?€)/, ''))
  return (
    <div className="w-full space-y-1 text-xs">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-muted-foreground truncate">
          {title ?? `Plafond ${euros(capCents)} · ${when}`}
        </span>
        <span
          className={cn(
            'shrink-0 font-medium tabular-nums',
            over && 'text-destructive',
          )}
        >
          {over ? `${euros(left)} max` : `Reste ${euros(left - amountCents)}`}
        </span>
      </div>
      <SplitBar
        gap={false}
        total={Math.max(capCents, 0)}
        parts={[
          {
            key: 'paid',
            value: Math.min(Math.max(paidCents, 0), capCents),
            color: 'var(--muted-foreground)',
            fill: 'pale',
          },
          {
            key: 'this',
            value: Math.min(Math.max(over ? left : amountCents, 0), left),
            // Red here is an error: the card cannot pay that much.
            color: over ? 'var(--destructive)' : 'var(--primary)',
          },
        ]}
      />
    </div>
  )
}

const euroFormat = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

/** One account shown, not chosen: a bank row's, or who paid. */
export function FixedAccount({
  paidBy,
  item,
  accounts,
}: {
  paidBy: string | null
  item: TransactionDto | undefined
  accounts: readonly AccountDto[]
}) {
  if (paidBy) {
    return (
      <div className="bg-muted/40 flex min-h-[52px] items-center gap-3 rounded-md px-4">
        <span className="bg-muted text-muted-foreground flex size-[36px] shrink-0 items-center justify-center rounded-full">
          <UserRoundIcon aria-hidden className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[16px]">
          Payé par {paidBy}
        </span>
      </div>
    )
  }
  const account = accounts.find((option) => option.id === item?.accountId)
  const icon = account ? ACCOUNT_TYPE_ICONS[account.type] : null
  return (
    <div className="bg-muted/40 flex min-h-[52px] items-center gap-3 rounded-md px-4 py-1.5">
      {icon && (
        <span
          className={cn(
            'flex size-[36px] shrink-0 items-center justify-center rounded-full',
            icon.className,
          )}
        >
          <icon.icon aria-hidden className="size-[18px]" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px]">
          {account?.name ?? item?.accountName ?? 'Compte'}
        </span>
        <span className="text-muted-foreground block text-[13px]">
          Le compte de la banque
        </span>
      </span>
    </div>
  )
}
