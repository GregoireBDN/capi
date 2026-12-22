import {
  Button,
  categoryIconComponent,
  cn,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingRow,
} from '@capi/ui'
import {
  CalendarDaysIcon,
  CheckIcon,
  SplitIcon,
  TagIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AccountType, CategoryDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { formatCalendarDate } from '#/lib/money'

/** A row the bank decides (#398): said, never opened. */
function FixedRow({
  icon,
  color,
  label,
  value,
}: {
  icon: LucideIcon
  color?: string
  label: string
  value: string
}) {
  return (
    <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
      <SettingDisc icon={icon} color={color} />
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
  label: string
  value: string
  onOpen: (() => void) | null
}) {
  const { onOpen, ...row } = props
  if (!onOpen) return <FixedRow {...row} />
  return <SettingRow {...row} onClick={onOpen} />
}

/**
 * The top of an edit (#1246, the owner's « A · Trois cartes »): the amount
 * (a tap types it), then one card with the category, the day and the
 * account, each opening its own screen. A bank row's amount, day and
 * account are the bank's: said, not opened.
 */
export function ManualEditOverview({
  amountText,
  invalid,
  bank,
  category,
  categoryText,
  split,
  date,
  account,
  onOpen,
}: {
  amountText: string
  invalid: boolean
  bank: boolean
  category: Pick<CategoryDto, 'icon' | 'color'> | null
  categoryText: string | null
  split: boolean
  date: string
  account: { name: string; type: AccountType | null } | null
  onOpen: (step: 'amount' | 'category' | 'details') => void
}) {
  const amountClass = cn(
    'block w-full text-center text-[34px] leading-tight font-semibold tabular-nums',
    invalid && 'text-destructive',
  )
  const accountLook = account?.type ? ACCOUNT_TYPE_ICONS[account.type] : null
  let categoryIcon: LucideIcon = TagIcon
  if (split) categoryIcon = SplitIcon
  else if (category) categoryIcon = categoryIconComponent(category.icon)
  return (
    <div className="space-y-4">
      {bank ? (
        <p className={amountClass}>{amountText}</p>
      ) : (
        <button
          type="button"
          aria-label={`Montant : ${amountText}`}
          className={cn(amountClass, 'touch-hitbox rounded-card py-1')}
          onClick={() => onOpen('amount')}
        >
          {amountText}
        </button>
      )}
      <div className={SETTING_GROUP_CLASS}>
        <SettingRow
          icon={categoryIcon}
          color={category?.color ?? undefined}
          label="Catégorie"
          value={categoryText ?? 'À choisir'}
          onClick={() => onOpen('category')}
        />
        <OverviewRow
          icon={CalendarDaysIcon}
          color="var(--chart-4)"
          label="Jour"
          value={date ? formatCalendarDate(date) : 'À choisir'}
          onOpen={bank ? null : () => onOpen('details')}
        />
        <OverviewRow
          icon={accountLook?.icon ?? WalletIcon}
          color={accountLook?.color ?? 'var(--chart-1)'}
          label="Compte"
          value={account?.name ?? 'À choisir'}
          onOpen={bank ? null : () => onOpen('details')}
        />
      </div>
    </div>
  )
}

/**
 * An edit's one action (#1246): ✓ « Enregistrer » under every screen,
 * whatever was changed on it.
 */
export function ManualEditSave({
  disabled,
  loading,
}: {
  disabled: boolean
  loading: boolean
}) {
  return (
    <div className="shrink-0 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] group-data-keyboard-open/sheet:pb-2">
      <Button
        type="submit"
        disabled={disabled}
        loading={loading}
        className="h-[52px] w-full rounded-full text-[17px] font-semibold [&_svg]:size-[20px]"
      >
        {!loading && <CheckIcon aria-hidden strokeWidth={2.6} />}
        Enregistrer
      </Button>
    </div>
  )
}
