import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { isRead, partLine } from '@capi/shared/document-filing'
import type { FilingChoice, FilingPart } from '@capi/shared/document-filing'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { displayLabel } from '@capi/shared/transaction-labels'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Landmark, Link2 } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { operationQuery } from '#/operations/queries'
import { Amount } from '#/ui/Amount'
import { askMonth } from '#/ui/ask-month'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { askOperation } from './ask-operation'
import type { Filed } from './use-filing'

const DISC = 44

interface PlaceProps {
  filed: Filed
  accounts: AccountDto[]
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
      <Row
        card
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

/** The accounts of the statement's kind, all of them when none is. */
function accountsOf(accounts: AccountDto[], part: FilingPart | null) {
  const kind = part?.accountKind
  const same = accounts.filter(({ type }) => !kind || type === kind)
  return same.length > 0 ? same : accounts
}

/** Its account, folded under one line; « Quel compte ? » while unknown. */
function Account({
  accounts,
  value,
  note,
  onPick,
}: {
  accounts: AccountDto[]
  value: string | null
  note: string | null
  onPick: (id: string) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const account = accounts.find(({ id }) => id === value)
  const look = account ? ACCOUNT_ICONS[account.type] : null
  const choices = (
    <View style={{ padding: 6 }}>
      <ChoiceRows
        value={account ? value : null}
        options={accounts.map(({ id, name, type }) => ({
          value: id,
          label: name,
          icon: ACCOUNT_ICONS[type].icon,
          color: theme[ACCOUNT_ICONS[type].tone],
        }))}
        onChange={(id) => {
          onPick(id)
          setOpen(false)
        }}
      />
    </View>
  )
  if (!account)
    return (
      <>
        <SectionTitle>Quel compte ?</SectionTitle>
        <Card>{choices}</Card>
      </>
    )
  return (
    <Card>
      <Row
        leading={
          <Disc
            icon={look?.icon ?? Landmark}
            color={theme[look?.tone ?? 'chart1']}
            size={DISC}
          />
        }
        title={account.name}
        subtitle={note ?? undefined}
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open && choices}
    </Card>
  )
}

function MonthDisc() {
  const theme = useTheme()
  return <Disc icon={CalendarDays} color={theme.chart2} size={DISC} />
}

const YEARS_BACK = 15
const NO_MONTHS: ReadonlySet<string> = new Set()

function Month({
  month,
  onPick,
}: {
  month: string | null
  onPick: (month: string) => void
}) {
  const current = currentMonth()
  return (
    <Row
      card
      leading={<MonthDisc />}
      title={formatMonth(month ?? current)}
      onPress={() =>
        askMonth({
          month,
          current,
          max: current,
          firstYear: Number(current.slice(0, 4)) - YEARS_BACK,
          withData: NO_MONTHS,
          onPick,
        })
      }
    />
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
  const theme = useTheme()
  const query = useQuery({ ...operationQuery(id ?? ''), enabled: id !== null })
  const item = id ? query.data : null
  return (
    <Row
      card
      leading={<Disc icon={Link2} color={theme.chart7} size={DISC} />}
      title={item ? displayLabel(item) : 'Quelle opération ?'}
      subtitle={item ? shortDay(item.bookingDate) : undefined}
      amount={item ? <Amount cents={item.amountCents} /> : undefined}
      onPress={() =>
        askOperation({ receipt, onPick: ({ id: picked }) => onPick(picked) })
      }
    />
  )
}
