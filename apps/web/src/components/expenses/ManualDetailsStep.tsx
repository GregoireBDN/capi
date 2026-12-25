import { cn, FieldError, IconDisc, OptionRow } from '@capi/ui'
import { UserRoundIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountDto, TransactionDto } from '#/api/types.gen'
import { DayStrip } from '#/components/dates'
import { ContactAvatar } from '#/components/owed'
import { AccountRows, FixedAccount } from './manual-fields'
import type { Person } from '@capi/shared/shares'

/** A title above its card, in plain words (#1246: no grey capitals). */
const GROUP_TITLE = 'px-1 text-[15px] font-semibold'

/** « Quelqu’un a payé pour moi » (#398): who paid, in the same frame. */
function PayerRow({
  payer,
  onOpen,
}: {
  payer: Person | null
  onOpen: () => void
}) {
  return (
    <OptionRow
      role={payer ? 'radio' : 'button'}
      tone="tint"
      mark={payer ? 'check' : 'chevron'}
      selected={payer !== null}
      leading={
        payer ? (
          <ContactAvatar name={payer.name} size="sm" />
        ) : (
          <IconDisc color="var(--chart-1)" tone="tint" className="size-[36px]">
            <UserRoundIcon className="size-[18px]" />
          </IconDisc>
        )
      }
      label={payer ? payer.name : 'Quelqu’un d’autre'}
      detail={payer ? 'Je lui dois ma part' : undefined}
      onClick={onOpen}
    />
  )
}

/** Adding a transfer (#398): the account it goes to (« Vers »). */
function TransferTo({
  id,
  choices,
  value,
  onChange,
  showError,
}: {
  id: string
  choices: readonly AccountDto[]
  value: string
  onChange: (accountId: string) => void
  showError: boolean
}) {
  return (
    <div className="space-y-2 pt-3">
      <p id={`${id}-to`} className={GROUP_TITLE}>
        Vers
      </p>
      <AccountRows
        labelId={`${id}-to`}
        accounts={choices}
        value={value}
        onChange={onChange}
      />
      {showError && <FieldError>Choisissez le compte qui reçoit.</FieldError>}
    </div>
  )
}

/** The account it is paid with: chosen, or fixed. */
interface AccountChoice {
  /** « Payé avec », « Crédité sur »… */
  title: string
  /** A bank row's account, or who paid it: shown, not chosen. */
  fixed: { paidBy: string | null; item: TransactionDto | undefined } | null
  accounts: readonly AccountDto[]
  choices: readonly AccountDto[]
  value: string
  onChange: (accountId: string) => void
  /** Adding an expense: who else may have paid it. */
  payer: { person: Person | null; onOpen: () => void } | null
  /** Adding a transfer: the account it goes to. */
  transferTo: {
    choices: readonly AccountDto[]
    value: string
    onChange: (accountId: string) => void
    showError: boolean
  } | null
  /** No cash account to choose from. */
  none: boolean
}

function AccountPicker({
  id,
  choice,
  voucherGauge,
}: {
  id: string
  choice: AccountChoice
  voucherGauge: ReactNode
}) {
  const { payer } = choice
  const payerRow = payer && (
    <PayerRow payer={payer.person} onOpen={payer.onOpen} />
  )
  return (
    <div className="space-y-2">
      <p id={`${id}-account`} className={GROUP_TITLE}>
        {choice.title}
      </p>
      {choice.fixed ? (
        <FixedAccount
          paidBy={choice.fixed.paidBy}
          item={choice.fixed.item}
          accounts={choice.accounts}
        />
      ) : (
        <AccountRows
          labelId={`${id}-account`}
          accounts={choice.choices}
          value={choice.value}
          onChange={choice.onChange}
          // Chosen, first: seen without scrolling (#1270).
          first={payer?.person ? payerRow : null}
        >
          {payer?.person ? null : payerRow}
        </AccountRows>
      )}
      {voucherGauge && <div className="px-1 pt-1">{voucherGauge}</div>}
      {choice.transferTo && <TransferTo id={id} {...choice.transferTo} />}
      {choice.none && (
        <p className="text-muted-foreground text-sm">
          Ajoutez d’abord un compte courant pour saisir une opération.
        </p>
      )}
    </div>
  )
}

interface ManualDetailsStepProps {
  id: string
  recap: ReactNode
  date: string
  onDateChange: (date: string) => void
  today: string
  /** The day's error, once shown. */
  dateError: string | null
  pickingDay: boolean
  onPickingDayChange: (picking: boolean) => void
  account: AccountChoice
  voucherGauge: ReactNode
}

/** « Détails »: the day on a strip, then the account. */
export function ManualDetailsStep({
  id,
  recap,
  date,
  onDateChange,
  today,
  dateError,
  pickingDay,
  onPickingDayChange,
  account,
  voucherGauge,
}: ManualDetailsStepProps) {
  return (
    <div
      data-sheet-scroll=""
      className={cn(
        'min-h-0 flex-1 space-y-5 overflow-x-hidden overscroll-contain px-4 pt-4 pb-6',
        // The month open takes the whole step, nothing to scroll (#398).
        pickingDay ? 'flex flex-col overflow-y-hidden' : 'overflow-y-auto',
      )}
    >
      {!pickingDay && recap}
      <div className={cn('space-y-1', pickingDay && 'min-h-0 flex-1')}>
        <DayStrip
          value={date}
          onChange={onDateChange}
          today={today}
          invalid={dateError !== null}
          onPickingChange={onPickingDayChange}
        />
        {!pickingDay && dateError && <FieldError>{dateError}</FieldError>}
      </div>
      {!pickingDay && (
        <AccountPicker id={id} choice={account} voucherGauge={voucherGauge} />
      )}
    </div>
  )
}
