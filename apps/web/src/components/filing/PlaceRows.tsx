import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { accountsOf, isRead, partLine } from '@capi/shared/document-filing'
import type { FilingChoice, FilingPart } from '@capi/shared/document-filing'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { formatShortDay } from '@capi/shared/statements'
import { displayLabel } from '@capi/shared/transaction-labels'
import { IconDisc, ItemRow, OptionRow, Sheet, useIsMobile } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CalendarDaysIcon, Link2Icon } from 'lucide-react'
import { useState } from 'react'
import type { AccountDto } from '#/api'
import { MonthPickerPanel } from '#/components/month'
import {
  EditorHeader,
  HalfSheetContent,
  SheetScroll,
} from '#/components/sheets'
import { ACCOUNT_TYPE_ICONS, SectionTitle } from '#/components/shared'
import { AccountTypeBadge, Amount } from '#/components/transactions'
import { operationQuery } from './find-operation'
import { OperationPanel } from './OperationPanel'
import type { Filed } from './use-filing'

interface PlaceProps {
  filed: Filed
  accounts: readonly AccountDto[]
  payslips: boolean
  onSay: (change: Partial<FilingChoice>) => void
}

/** What goes with the place chosen: its account, its month, its operation. */
export function PlaceRows(props: PlaceProps) {
  const { filed, payslips, onSay } = props
  const { document, choice } = filed
  if (!document) return null
  if (choice.place === 'statement') return <Accounts {...props} />
  if (choice.place === 'receipt')
    return (
      <Operation
        id={choice.transactionId}
        receipt={filed.receipt}
        onPick={(transactionId) => onSay({ transactionId })}
      />
    )
  if (choice.place !== 'payslip') return null
  if (isRead(document, 'payslip', payslips) && document.kind === 'payslip')
    return document.month ? (
      <ItemRow
        variant="card"
        leading={<MonthDisc />}
        title={formatMonth(document.month)}
        subtitle={document.employer ?? undefined}
      />
    ) : null
  return <Month month={choice.month} onPick={(month) => onSay({ month })} />
}

/** The account of each statement; its month too when Capi does not read it. */
function Accounts({ filed, accounts, onSay }: PlaceProps) {
  const { document, choice } = filed
  const read = document?.kind === 'statement'
  const parts: (FilingPart | null)[] = read ? document.parts : [null]
  const pick = (at: number, accountId: string) =>
    onSay({
      accountIds: choice.accountIds.map((id, i) => (i === at ? accountId : id)),
    })
  return (
    <>
      {parts.map((part, at) => (
        <Account
          key={at}
          accounts={accountsOf(accounts, part)}
          value={choice.accountIds[at] ?? null}
          note={part && partLine(part, parts.length > 1)}
          onPick={(id) => pick(at, id)}
        />
      ))}
      {!read && (
        <Month month={choice.month} onPick={(month) => onSay({ month })} />
      )}
    </>
  )
}

/** Its account, folded under one line; « Quel compte ? » while unknown. */
function Account({
  accounts,
  value,
  note,
  onPick,
}: {
  accounts: readonly AccountDto[]
  value: string | null
  note: string | null
  onPick: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const account = accounts.find(({ id }) => id === value)
  const choices = (
    <div role="radiogroup" aria-label="Compte" className="space-y-1 py-1.5">
      {accounts.map(({ id, name, type }) => (
        <OptionRow
          key={id}
          selected={id === value}
          leading={
            // Its tint would melt into the blue of the one chosen.
            <span className="bg-card inline-flex rounded-full">
              <AccountTypeBadge type={type} />
            </span>
          }
          label={name}
          onClick={() => {
            onPick(id)
            setOpen(false)
          }}
        />
      ))}
    </div>
  )
  if (!account)
    return (
      <div>
        <SectionTitle title="Quel compte ?" />
        <div className="card-surface rounded-card">{choices}</div>
      </div>
    )
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[account.type]
  return (
    <div className="card-surface rounded-card">
      <ItemRow
        className="px-3 py-2.5"
        leading={
          <IconDisc size="lg" color={color} tone="tint">
            <Icon />
          </IconDisc>
        }
        title={account.name}
        subtitle={note ?? undefined}
        open={open}
        onClick={() => setOpen(!open)}
      />
      {open && choices}
    </div>
  )
}

const MonthDisc = () => (
  <IconDisc size="lg" color="var(--chart-2)" tone="tint">
    <CalendarDaysIcon />
  </IconDisc>
)

function Month({
  month,
  onPick,
}: {
  month: string | null
  onPick: (month: string) => void
}) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const max = currentMonth()
  const shown = month ?? max
  return (
    <>
      <ItemRow
        variant="card"
        leading={<MonthDisc />}
        title={formatMonth(shown)}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <HalfSheetContent isMobile={isMobile}>
          <EditorHeader title="Mois" />
          <SheetScroll className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <MonthPickerPanel
              open={open}
              large
              month={shown}
              max={max}
              onSelect={(picked) => {
                onPick(picked)
                setOpen(false)
              }}
            />
          </SheetScroll>
        </HalfSheetContent>
      </Sheet>
    </>
  )
}

function Operation({
  id,
  receipt,
  onPick,
}: {
  id: string | null
  receipt?: PrintedReceipt
  onPick: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const query = useQuery({ ...operationQuery(id ?? ''), enabled: id !== null })
  const item = id ? query.data : null
  return (
    <>
      <ItemRow
        variant="card"
        leading={
          <IconDisc size="lg" color="var(--chart-7)" tone="tint">
            <Link2Icon />
          </IconDisc>
        }
        title={item ? displayLabel(item) : 'Quelle opération ?'}
        wrapTitle={Boolean(item)}
        subtitle={
          item
            ? formatShortDay(item.bookingDate, currentMonth().slice(0, 4))
            : undefined
        }
        amount={item ? <Amount cents={item.amountCents} /> : undefined}
        onClick={() => setOpen(true)}
      />
      <OperationPanel
        open={open}
        onOpenChange={setOpen}
        receipt={receipt}
        onPick={(picked) => {
          onPick(picked.id)
          setOpen(false)
        }}
      />
    </>
  )
}
