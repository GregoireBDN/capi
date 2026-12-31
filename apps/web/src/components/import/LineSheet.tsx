import {
  Amount,
  categoryIconComponent,
  SETTING_GROUP_CLASS,
  SettingRow,
  SettingSwitchRow,
} from '@capi/ui'
import { formatListDay } from '@capi/shared/calendar'
import {
  lineChoices,
  lineReady,
  NOTHING_SAID,
  repaymentDraftOf,
  transferCategoryId,
  withKind,
  withSaid,
} from '@capi/shared/statement-line'
import type {
  LineChoice,
  LineEdit,
  StatementEntry,
} from '@capi/shared/statement-line'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  CheckIcon,
  CircleDashedIcon,
  HandCoinsIcon,
  HandshakeIcon,
  ShoppingBagIcon,
  ZapIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { CategoryDto, ImportPreviewRowDto } from '#/api'
import { CategoryPicker } from '#/components/categories'
import { contactsQuery, ShareFields } from '#/components/owed'
import { HalfFormSheet, SheetScroll } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { FollowScreen } from '#/components/subscriptions'
import { CounterpartScreen } from '#/components/transactions'
import { useModules } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import { LineRepayment } from './LineRepayment'

/** What the panel says of a line: its category and the rest. */
export interface LineSaid {
  edit: LineEdit
  categoryId: string | null
}

/** A line whose panel is asked for; a new object opens it afresh. */
export interface AskedLine extends LineSaid {
  /** Tells one opening from the next. */
  turn: number
  row: ImportPreviewRowDto
  /** The statement's other new lines, with what is said of them. */
  others: StatementEntry<CategoryDto>[]
}

interface LineSheetProps {
  asked: AskedLine | null
  accountId: string
  accountName: string
  categories: readonly CategoryDto[]
  onClose: () => void
  /** « C'est bon »: kept with the statement, nothing is saved. */
  onSaid: (row: ImportPreviewRowDto, said: LineSaid) => void
}

/**
 * A line of a statement, said in full before it is added (#1833, « Capi
 * propose, tu réponds »): its category, then what else it is. Each row opens
 * a page of the same panel, the transaction editor's own screens.
 */
export function LineSheet({ asked, ...props }: LineSheetProps) {
  // Kept while the panel slides out.
  const [shown, setShown] = useState(asked)
  if (asked && asked !== shown) setShown(asked)
  if (!shown) return null
  return (
    <LineForm key={shown.turn} {...props} asked={shown} open={asked !== null} />
  )
}

type Page = 'category' | Exclude<LineChoice['key'], 'one-off'>

const LOOKS: Record<LineChoice['key'], { icon: LucideIcon; color: string }> = {
  repayment: { icon: HandshakeIcon, color: 'var(--chart-income)' },
  refund: { icon: ShoppingBagIcon, color: 'var(--chart-7)' },
  share: { icon: HandCoinsIcon, color: 'var(--chart-2)' },
  subscription: { icon: CalendarClockIcon, color: 'var(--chart-5)' },
  transfer: { icon: ArrowLeftRightIcon, color: 'var(--chart-savings)' },
  'one-off': { icon: ZapIcon, color: 'var(--chart-4)' },
}

function LineForm({
  asked,
  open,
  accountId,
  accountName,
  categories,
  onClose,
  onSaid,
}: Omit<LineSheetProps, 'asked'> & { asked: AskedLine; open: boolean }) {
  const { row } = asked
  const isOn = useModules()
  const accounts = useQuery(accountsQuery).data ?? []
  const [said, setSaid] = useState<LineSaid>(asked)
  const [page, setPage] = useState<Page | null>(null)
  const { edit } = said
  const category = categories.find(({ id }) => id === said.categoryId)
  const name = row.merchant ?? row.rawLabel
  const say = (change: Partial<LineEdit>) =>
    setSaid({ ...said, edit: withSaid(edit, change) })
  const choices = lineChoices({
    amountCents: row.amountCents,
    edit,
    category: {
      name: category?.name ?? null,
      kind: category?.kind ?? row.kind,
    },
    accounts: accounts.filter(
      ({ id, archivedAt }) => id !== accountId && !archivedAt,
    ),
    on: {
      repayments: isOn('shared-expenses'),
      subscriptions: isOn('subscriptions'),
    },
  })
  return (
    <HalfFormSheet
      open={open}
      onClose={onClose}
      title={name}
      description={formatListDay(row.bookingDate, true)}
      about
      loading={false}
      main={{ icon: CheckIcon, label: 'C’est bon' }}
      disabled={!lineReady(edit, row.amountCents)}
      onSubmit={() => onSaid(row, said)}
      page={
        page
          ? linePage(page, {
              asked,
              said,
              accountId,
              accountName,
              categories,
              setSaid,
              onBack: () => setPage(null),
            })
          : undefined
      }
    >
      <p className="font-figure pb-1 text-center text-[44px] leading-none">
        <Amount cents={row.amountCents} />
      </p>
      <div className={SETTING_GROUP_CLASS}>
        <SettingRow
          icon={
            category
              ? categoryIconComponent(category.icon ?? undefined)
              : CircleDashedIcon
          }
          color={category?.color ?? 'var(--chart-warning)'}
          label="Catégorie"
          value={category?.name ?? 'À classer'}
          onClick={() => setPage('category')}
        />
      </div>
      <div className={SETTING_GROUP_CLASS}>
        {choices.map(({ key, label, value }) =>
          key === 'one-off' ? (
            <SettingSwitchRow
              key={key}
              {...LOOKS[key]}
              label={label}
              checked={edit.isOneOff}
              onCheckedChange={(isOneOff) => say({ isOneOff })}
            />
          ) : (
            <SettingRow
              key={key}
              {...LOOKS[key]}
              label={label}
              value={
                value ? (
                  <span className="text-primary font-semibold">{value}</span>
                ) : undefined
              }
              onClick={() => setPage(key)}
            />
          ),
        )}
      </div>
    </HalfFormSheet>
  )
}

interface PageProps {
  asked: AskedLine
  said: LineSaid
  accountId: string
  accountName: string
  categories: readonly CategoryDto[]
  setSaid: (said: LineSaid) => void
  onBack: () => void
}

/** The page a row opens in place of the panel's. */
function linePage(page: Page, props: PageProps): HalfSheetPage {
  const { onBack } = props
  switch (page) {
    case 'category':
      return {
        title: 'Classer dans',
        onBack,
        tall: true,
        content: <CategoryPage {...props} />,
      }
    case 'refund':
      return {
        title: 'Achat remboursé',
        onBack,
        tall: true,
        content: <CategoryPage {...props} refund />,
      }
    case 'share':
      return { title: 'Partagée', onBack, content: <SharePage {...props} /> }
    case 'subscription':
      return {
        title: 'Abonnement',
        onBack,
        content: <FollowPage {...props} />,
      }
    case 'repayment':
      return {
        title:
          props.asked.row.amountCents > 0 ? 'On me rembourse' : 'Je rembourse',
        onBack,
        content: (
          <LineRepayment
            amountCents={props.asked.row.amountCents}
            others={props.asked.others}
            category={
              props.categories.find(({ id }) => id === props.said.categoryId) ??
              null
            }
            draft={repaymentDraftOf(props.said.edit)}
            onChange={({ link }) =>
              props.setSaid({
                ...props.said,
                edit: withSaid(props.said.edit, { repays: link?.items ?? [] }),
              })
            }
            onDone={onBack}
          />
        ),
      }
    case 'transfer':
      return {
        title:
          props.asked.row.amountCents < 0
            ? 'Vers un autre compte'
            : 'Depuis un autre compte',
        onBack,
        content: <TransferPage {...props} />,
      }
  }
}

/** Every category, or for a purchase paid back the expenses' only. */
function CategoryPage({
  categories,
  said,
  setSaid,
  onBack,
  refund = false,
}: PageProps & { refund?: boolean }) {
  return (
    <CategoryPicker
      categories={categories}
      kinds={refund ? ['expense'] : undefined}
      value={said.categoryId}
      onPick={(categoryId) => {
        const kind = categories.find(({ id }) => id === categoryId)!.kind
        // A purchase paid back is nothing else.
        const edit = refund
          ? { ...NOTHING_SAID, isOneOff: said.edit.isOneOff }
          : withKind(said.edit, kind)
        setSaid({ categoryId, edit })
        onBack()
      }}
    />
  )
}

function SharePage({ asked, said, setSaid }: PageProps) {
  const contacts = useQuery(contactsQuery())
  return (
    <SheetScroll className="px-4 pt-3 pb-6">
      <ShareFields
        totalCents={Math.abs(asked.row.amountCents)}
        draft={said.edit.share}
        onChange={(share) =>
          setSaid({ ...said, edit: withSaid(said.edit, { share }) })
        }
        contacts={contacts.data ?? []}
      />
    </SheetScroll>
  )
}

function FollowPage({ asked, said, accountName, setSaid, onBack }: PageProps) {
  return (
    <FollowScreen
      item={{
        ...asked.row,
        accountName,
        prepaidSuggestion: null,
        recurringItem: null,
      }}
      value={said.edit}
      onChange={(choice) => {
        setSaid({ ...said, edit: withSaid(said.edit, choice) })
        onBack()
      }}
    />
  )
}

/** The other account files the line too: a move is never an expense. */
function TransferPage({
  asked,
  said,
  accountId,
  categories,
  setSaid,
  onBack,
}: PageProps) {
  const accounts = useQuery(accountsQuery).data ?? []
  return (
    <SheetScroll className="px-4 pt-3 pb-6">
      <CounterpartScreen
        item={{ accountId, amountCents: asked.row.amountCents }}
        value={said.edit.counterpartAccountId}
        onPick={(counterpartAccountId) => {
          const account = accounts.find(({ id }) => id === counterpartAccountId)
          setSaid({
            edit: withSaid(said.edit, { counterpartAccountId }),
            categoryId: account
              ? (transferCategoryId(categories, account) ?? said.categoryId)
              : asked.row.categoryId,
          })
          onBack()
        }}
      />
    </SheetScroll>
  )
}
