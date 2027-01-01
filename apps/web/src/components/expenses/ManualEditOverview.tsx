import { categoryIconComponent, cn, SettingDisc, SettingRow } from '@capi/ui'
import { CalendarDaysIcon, SplitIcon, TagIcon, WalletIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AccountType, CategoryDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { maskAmount } from '@capi/ui/lib/discreet'
import { MoneyCard, WHOLE_VALUE } from '#/components/sheets'
import { figureSize } from '@capi/shared/amounts'
import { formatCalendarDate } from '@capi/shared/money'

/** A row the bank decides (#398): said, never opened. */
function FixedRow({
  icon,
  color,
  solid,
  label,
  value,
}: {
  icon: LucideIcon
  color?: string
  solid?: boolean
  label: string
  value: string
}) {
  return (
    <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
      <SettingDisc icon={icon} color={color} solid={solid} />
      <span className="break-normal">{label}</span>
      <span className="text-muted-foreground min-w-0 flex-1 truncate py-2 text-right">
        {value}
      </span>
    </div>
  )
}

/** One row of the card: a button, or the bank's value when it is fixed. */
function OverviewRow(props: {
  icon: LucideIcon
  color?: string
  solid?: boolean
  label: string
  value: string
  onOpen: (() => void) | null
}) {
  const { onOpen, ...row } = props
  if (!onOpen) return <FixedRow {...row} />
  return <SettingRow {...row} onClick={onOpen} />
}

interface FiledRowsProps {
  bank: boolean
  /** The category's icon and colour, those of a split. */
  look: { icon: LucideIcon; color?: string }
  categoryText: string | null
  date: string
  account: { name: string; type: AccountType | null } | null
  onOpen: (step: 'amount' | 'category' | 'details') => void
}

/** What files it: category, day, account, each opening its own screen. */
function FiledRows({
  bank,
  look,
  categoryText,
  date,
  account,
  onOpen,
}: FiledRowsProps) {
  const accountLook = account?.type ? ACCOUNT_TYPE_ICONS[account.type] : null
  const onDetails = bank ? null : () => onOpen('details')
  return (
    <div className={cn('-mx-3 overflow-hidden', WHOLE_VALUE)}>
      <SettingRow
        {...look}
        label="Catégorie"
        value={categoryText ?? 'À choisir'}
        onClick={() => onOpen('category')}
      />
      <OverviewRow
        icon={CalendarDaysIcon}
        color="var(--chart-4)"
        label="Jour"
        value={date ? formatCalendarDate(date) : 'À choisir'}
        onOpen={onDetails}
      />
      <OverviewRow
        icon={accountLook?.icon ?? WalletIcon}
        color={accountLook?.color ?? 'var(--chart-1)'}
        solid={accountLook !== null}
        label="Compte"
        value={account?.name ?? 'À choisir'}
        onOpen={onDetails}
      />
    </div>
  )
}

/** The amount in the card: a tap types it, unless it is the bank's. */
function CardAmount({
  text,
  invalid,
  onOpen,
}: {
  text: string
  invalid: boolean
  onOpen: (() => void) | null
}) {
  const shown = maskAmount(text)
  const look = {
    className: cn(
      'font-figure block w-full text-center leading-[1.15] whitespace-nowrap',
      invalid && 'text-destructive',
    ),
    // Without its sign and its « € »: smaller for a long amount.
    style: { fontSize: Math.min(50, figureSize(text.slice(2, -2))) },
  }
  if (!onOpen) return <p {...look}>{shown}</p>
  return (
    <button
      type="button"
      aria-label={`Montant : ${shown}`}
      onClick={onOpen}
      {...look}
      className={cn(
        look.className,
        'focus-visible:ring-ring/50 rounded-2xl outline-none focus-visible:ring-3',
      )}
    >
      {shown}
    </button>
  )
}

/**
 * The top of an edit (#1917, the owner's « Icône au milieu »; #1246): one
 * card on the model of the money panels, the category's icon on its edge, the
 * operation's name, its amount (a tap types it), then the category, the day
 * and the account, each opening its own screen. A bank row's amount, day and
 * account are the bank's: said, not opened.
 */
export function ManualEditOverview({
  name,
  amount,
  category,
  split,
  ...filed
}: Omit<FiledRowsProps, 'look'> & {
  name: string
  amount: { text: string; invalid: boolean }
  category: Pick<CategoryDto, 'icon' | 'color'> | null
  split: boolean
}) {
  let icon: LucideIcon = TagIcon
  if (split) icon = SplitIcon
  else if (category) icon = categoryIconComponent(category.icon)
  const Icon = icon
  const look = { icon, color: category?.color ?? undefined }
  return (
    <MoneyCard
      corners={false}
      name={name}
      badge={{
        color: look.color ?? 'var(--primary)',
        children: <Icon aria-hidden />,
      }}
      rows={<FiledRows {...filed} look={look} />}
    >
      <CardAmount
        {...amount}
        onOpen={filed.bank ? null : () => filed.onOpen('amount')}
      />
    </MoneyCard>
  )
}
