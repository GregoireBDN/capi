import { formatListDay } from '@capi/shared/calendar'
import {
  lineChoices,
  lineRepaymentOptions,
  NOTHING_SAID,
  repaymentDraftOf,
  transferCategoryId,
  withKind,
  withSaid,
} from '@capi/shared/statement-line'
import type { LineChoice } from '@capi/shared/statement-line'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  CalendarClock,
  CircleDashed,
  HandCoins,
  Handshake,
  ShoppingBag,
  Zap,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { FollowChoicePage } from '#/operations/MorePages'
import { CounterpartPage } from '#/operations/OptionPages'
import { contactsQuery } from '#/operations/queries'
import { ShareFields } from '#/operations/SharePage'
import { transferOptionsQuery } from '#/owed/queries'
import { RepaymentChoice } from '#/settle/RepaymentPage'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { PanelPage } from '#/ui/PanelPage'
import { SwitchRow, ValueRow } from '#/ui/SettingRow'
import type { LineSaid, NewLineAsked } from './ask-new-line'
import { CategoryChoice } from './CategoryChoice'

/** The pages a row opens beside the panel's first. */
export type LinePage = 'category' | Exclude<LineChoice['key'], 'one-off'>

const LOOKS: Record<
  LineChoice['key'],
  { icon: LucideIcon; tone: keyof Theme }
> = {
  repayment: { icon: Handshake, tone: 'good' },
  refund: { icon: ShoppingBag, tone: 'chart7' },
  share: { icon: HandCoins, tone: 'chart2' },
  subscription: { icon: CalendarClock, tone: 'chart5' },
  transfer: { icon: ArrowLeftRight, tone: 'chart1' },
  'one-off': { icon: Zap, tone: 'chart4' },
}

const ROWS_CARD = { paddingVertical: 6, paddingHorizontal: 14 }

interface PagesProps {
  asked: NewLineAsked
  said: LineSaid
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
  onChange: (said: LineSaid) => void
}

/** The category's name and colour, then what else the line is. */
export function LineMainPage({
  asked,
  said,
  categories,
  accounts,
  onChange,
  onOpen,
}: PagesProps & { onOpen: (page: LinePage) => void }) {
  const theme = useTheme()
  const isOn = useModules()
  const { row } = asked
  const category = categories.find(({ id }) => id === said.categoryId)
  const choices = lineChoices({
    amountCents: row.amountCents,
    edit: said.edit,
    category: {
      name: category?.name ?? null,
      kind: category?.kind ?? row.kind,
    },
    accounts: accounts.filter(
      ({ id, archivedAt }) => id !== asked.accountId && !archivedAt,
    ),
    on: {
      repayments: isOn('shared-expenses'),
      subscriptions: isOn('subscriptions'),
    },
  })
  return (
    <PanelPage
      title={row.merchant ?? row.rawLabel}
      about={formatListDay(row.bookingDate, true)}
      foot={110}
    >
      <Amount
        cents={row.amountCents}
        size={44}
        weight="figure"
        style={{ textAlign: 'center' }}
      />
      <Card style={ROWS_CARD}>
        <ValueRow
          icon={category ? categoryIcon(category.icon) : CircleDashed}
          color={category?.color ?? theme.amber}
          label="Catégorie"
          value={category?.name ?? 'À classer'}
          onPress={() => onOpen('category')}
        />
      </Card>
      <Card style={ROWS_CARD}>
        {choices.map(({ key, label, value }) => {
          const look = {
            icon: LOOKS[key].icon,
            color: theme[LOOKS[key].tone] as string,
            label,
          }
          return key === 'one-off' ? (
            <SwitchRow
              key={key}
              {...look}
              value={said.edit.isOneOff}
              onChange={(isOneOff) =>
                onChange({ ...said, edit: withSaid(said.edit, { isOneOff }) })
              }
            />
          ) : (
            <ValueRow
              key={key}
              {...look}
              chosen
              value={value ?? undefined}
              onPress={() => onOpen(key)}
            />
          )
        })}
      </Card>
    </PanelPage>
  )
}

/** The page a row opened: ‹ goes back to the line. */
export function LineDetailPage({
  page,
  ...props
}: PagesProps & { page: LinePage; onBack: () => void }) {
  const { asked, said, accounts, categories, onChange, onBack } = props
  switch (page) {
    case 'category':
      return <CategoryPage {...props} />
    case 'refund':
      return <CategoryPage {...props} refund />
    case 'share':
      return <LineSharePage {...props} />
    case 'subscription':
      return (
        <FollowChoicePage
          item={asked.row}
          value={said.edit}
          onChange={(choice) =>
            onChange({ ...said, edit: withSaid(said.edit, choice) })
          }
          onBack={onBack}
        />
      )
    case 'repayment':
      return <LineRepaymentPage {...props} />
    case 'transfer':
      return (
        <CounterpartPage
          title={
            asked.row.amountCents < 0
              ? 'Vers un autre compte'
              : 'Depuis un autre compte'
          }
          item={{
            accountId: asked.accountId,
            amountCents: asked.row.amountCents,
          }}
          value={said.edit.counterpartAccountId}
          accounts={accounts}
          onBack={onBack}
          onPick={(counterpartAccountId) => {
            const other = accounts.find(({ id }) => id === counterpartAccountId)
            onChange({
              edit: withSaid(said.edit, { counterpartAccountId }),
              // The other account files it: a move is never an expense.
              categoryId: other
                ? (transferCategoryId(categories, other) ?? said.categoryId)
                : asked.row.categoryId,
            })
            onBack()
          }}
        />
      )
  }
}

type DetailProps = PagesProps & { onBack: () => void }

/** Every category, or for a purchase paid back the expenses' only. */
function CategoryPage({
  asked,
  said,
  categories,
  onChange,
  onBack,
  refund = false,
}: DetailProps & { refund?: boolean }) {
  const category = categories.find(({ id }) => id === said.categoryId)
  return (
    <DetailPage
      title={refund ? 'Achat remboursé' : 'Classer dans'}
      onBack={onBack}
    >
      <CategoryChoice
        categories={categories}
        kind={refund ? 'expense' : (category?.kind ?? asked.row.kind)}
        only={refund}
        value={said.categoryId}
        onPick={({ id, kind }) => {
          onChange({
            categoryId: id,
            // A purchase paid back is nothing else.
            edit: refund
              ? { ...NOTHING_SAID, isOneOff: said.edit.isOneOff }
              : withKind(said.edit, kind),
          })
          onBack()
        }}
      />
    </DetailPage>
  )
}

function LineSharePage({ asked, said, onChange, onBack }: DetailProps) {
  const contacts = useQuery(contactsQuery)
  return (
    <DetailPage title="Partagée" onBack={onBack}>
      <ShareFields
        totalCents={Math.abs(asked.row.amountCents)}
        draft={said.edit.share}
        contacts={contacts.data ?? []}
        onChange={(share) =>
          onChange({ ...said, edit: withSaid(said.edit, { share }) })
        }
      />
    </DetailPage>
  )
}

/** What is owed in Capi, and the shares said on the statement's other lines. */
function LineRepaymentPage({
  asked,
  said,
  categories,
  onChange,
  onBack,
}: DetailProps) {
  const [contactId, setContactId] = useState<string | null>(null)
  const { amountCents } = asked.row
  const options = useQuery({
    ...transferOptionsQuery(amountCents, contactId),
    // The cards stay in place while another person's lines load.
    placeholderData: keepPreviousData,
    select: (data) => lineRepaymentOptions(data, asked.others),
  })
  return (
    <RepaymentChoice
      item={{
        amountCents,
        repayments: [],
        category: categories.find(({ id }) => id === said.categoryId) ?? null,
      }}
      options={options}
      draft={repaymentDraftOf(said.edit)}
      onPick={setContactId}
      onChange={({ link }) =>
        onChange({
          ...said,
          edit: withSaid(said.edit, { repays: link?.items ?? [] }),
        })
      }
      onBack={onBack}
    />
  )
}
