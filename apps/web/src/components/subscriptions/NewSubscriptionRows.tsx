import {
  categoryIconComponent,
  cn,
  DateField,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingRow,
} from '@capi/ui'
import {
  CalendarIcon,
  ClockIcon,
  GiftIcon,
  LandmarkIcon,
  ReceiptIcon,
  TagIcon,
  UsersIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountDto, CategoryDto, ContactDto } from '#/api/types.gen'
import { parseEurosToCents } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { displayLabel } from '@capi/shared/transaction-labels'
import { formatCents } from '@capi/shared/money'
import { addDays } from '@capi/shared/days'
import { shareWrong } from './new-subscription'
import type { NewSubscription } from './new-subscription'
import { RHYTHM_LABELS } from './RhythmList'

/** A first charge may be up to a year back (a plan change) or ahead. */
const DAYS_AROUND = 366

/** The pages of « Nouvel abonnement », in its form's place. */
export type NewSubscriptionPage =
  | 'rhythm'
  | 'payment'
  | 'account'
  | 'category'
  | 'share'

/** Under 360px a value goes whole under its label, never cut. */
const WHOLE_VALUE =
  'max-[359px]:[&_[data-slot=setting-value]]:basis-auto max-[359px]:[&_[data-slot=setting-value]]:text-left'

/** A field that reads as the row's value: no box, on the right. */
const BARE =
  'h-[44px] w-full rounded-lg border-0 bg-transparent bg-none px-1 text-[16px] shadow-none md:text-[16px]'

/** A setting whose field is in the row. */
function FieldLine({
  icon,
  color,
  label,
  htmlFor,
  stacks = false,
  children,
}: {
  icon: LucideIcon
  color: string
  label: string
  htmlFor: string
  /** Under 360px the field goes whole under its label. */
  stacks?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
      <SettingDisc icon={icon} color={color} />
      <div
        className={cn(
          'flex min-w-0 flex-1 items-center gap-x-3',
          stacks && 'max-[359px]:flex-col max-[359px]:items-stretch',
        )}
      >
        <label
          htmlFor={htmlFor}
          className={cn(
            'shrink-0 py-2 break-normal',
            stacks && 'max-[359px]:pb-0',
          )}
        >
          {label}
        </label>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}

/** « Camille · 5,00 € », what the row « Partager » says. */
function shareText(
  draft: NewSubscription,
  contacts: readonly ContactDto[],
): string {
  const contact = contacts.find((one) => one.id === draft.contactId)
  if (!contact) return 'Non'
  if (shareWrong(draft)) return 'À compléter'
  return draft.shareHow === 'half'
    ? `${contact.name} · moitié`
    : `${contact.name} · ${formatCents(parseEurosToCents(draft.shareAmount) ?? 0)}`
}

/** « Rythme », the first row: its choices are a page of the panel. */
function RhythmRow({
  draft,
  onOpen,
}: {
  draft: NewSubscription
  onOpen: (page: NewSubscriptionPage) => void
}) {
  return (
    <SettingRow
      className={WHOLE_VALUE}
      icon={ClockIcon}
      color="var(--chart-4)"
      label="Rythme"
      value={RHYTHM_LABELS[draft.rhythm]}
      onClick={() => onOpen('rhythm')}
    />
  )
}

/** What is asked under the card of a charge that comes back (#914). */
export function ChargeRows({
  id,
  draft,
  changing,
  today,
  account,
  category,
  contacts,
  onChange,
  onOpen,
}: {
  id: string
  draft: NewSubscription
  /** A plan change keeps its account, category and share. */
  changing: boolean
  today: string
  account: AccountDto | undefined
  category: CategoryDto | undefined
  /** null: the shared expenses are off. */
  contacts: readonly ContactDto[] | null
  onChange: (patch: Partial<NewSubscription>) => void
  onOpen: (page: NewSubscriptionPage) => void
}) {
  return (
    <div className={SETTING_GROUP_CLASS}>
      <RhythmRow draft={draft} onOpen={onOpen} />
      <FieldLine
        icon={CalendarIcon}
        color="var(--chart-1)"
        label="1er prélèvement"
        htmlFor={`${id}-start`}
        stacks
      >
        <DateField
          id={`${id}-start`}
          value={draft.startsOn}
          onChange={(startsOn) => onChange({ startsOn })}
          min={addDays(today, -DAYS_AROUND)}
          max={addDays(today, DAYS_AROUND)}
          today={today}
          title="1er prélèvement"
          className={cn(
            BARE,
            'justify-end max-[359px]:justify-start max-[359px]:px-0 [&_svg]:hidden',
          )}
        />
      </FieldLine>
      {!changing && (
        <>
          <SettingRow
            className={WHOLE_VALUE}
            icon={LandmarkIcon}
            label="Compte"
            value={account?.name ?? 'Choisir'}
            onClick={() => onOpen('account')}
          />
          <SettingRow
            className={WHOLE_VALUE}
            icon={category ? categoryIconComponent(category.icon) : TagIcon}
            color={category?.color ?? undefined}
            label="Catégorie"
            value={category?.name ?? 'Aucune'}
            onClick={() => onOpen('category')}
          />
          {contacts && (
            <SettingRow
              className={WHOLE_VALUE}
              icon={UsersIcon}
              color="var(--chart-2)"
              label="Partager"
              value={shareText(draft, contacts)}
              onClick={() => onOpen('share')}
            />
          )}
        </>
      )}
      <FieldLine
        icon={GiftIcon}
        color="var(--chart-6)"
        label="Crédit restant"
        htmlFor={`${id}-credit`}
      >
        <AmountField
          id={`${id}-credit`}
          placeholder="0,00"
          groupClassName={cn(
            BARE,
            'not-focus-within:bg-transparent! not-focus-within:shadow-none! [&_[data-slot=input-group-addon]]:pr-0',
          )}
          className="h-full px-1 text-right text-[16px] md:text-[16px]"
          value={draft.credit}
          onValueChange={(credit) => onChange({ credit })}
        />
      </FieldLine>
    </div>
  )
}

/** Paid upfront (#314): its payment says the amount, the day, the account. */
export function PaymentRowCard({
  draft,
  onOpen,
}: {
  draft: NewSubscription
  onOpen: (page: NewSubscriptionPage) => void
}) {
  return (
    <div className={SETTING_GROUP_CLASS}>
      <RhythmRow draft={draft} onOpen={onOpen} />
      <SettingRow
        className={WHOLE_VALUE}
        icon={ReceiptIcon}
        label="Paiement"
        value={draft.payment ? displayLabel(draft.payment) : 'Choisir'}
        onClick={() => onOpen('payment')}
      />
    </div>
  )
}
