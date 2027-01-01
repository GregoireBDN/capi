import {
  CalendarDays,
  CircleHelp,
  Flag,
  PencilLine,
  Zap,
} from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import type { EditFields } from '@capi/shared/transaction-edit'
import {
  centsToInput,
  figureSize,
  groupedAmount,
  typedFigure,
} from '@capi/shared/amounts'
import { secondaryLabel, sheetName } from '@capi/shared/transaction-labels'
import { typedText } from '#/lib/typed-text'
import { WeekCard } from '#/ui/WeekCard'
import type { AccountDto, CategoryDto, TransactionDto } from '#/api/types.gen'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { AmountSign } from '#/ui/AmountSign'
import { Card } from '#/ui/Card'
import { CategoryPicker } from '#/ui/CategoryPicker'
import { ChoiceRows } from '#/ui/Choices'
import {
  NameRow,
  NoteRow,
  SettingRow,
  SwitchRow,
  ValueRow,
} from '#/ui/SettingRow'
import { MoneyCard } from '#/amount/MoneyCard'
import { FigureInput } from '#/amount/MoneyFigure'
import { T } from '#/ui/T'
import { DetailPage, ROOM } from './DetailPage'
import type { More } from './MorePages'
import type { Option } from './OptionPages'

export type Detail =
  | 'category'
  | 'day'
  | 'account'
  | 'repayment'
  | Option
  | More

const CARD = { paddingVertical: 6, paddingHorizontal: 14 }

interface PageProps {
  item: TransactionDto
  fields: EditFields
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
  onChange: (change: Partial<EditFields>) => void
}

/**
 * The operation as the web app's editor shows it (#398): its amount, then
 * what files it (category, day, account), then what is said of it. A bank
 * row keeps the bank's amount, day, account and label (#398).
 */
export function MainPage({
  item,
  fields,
  categories,
  accounts,
  error,
  options,
  mergeKey,
  onChange,
  onOpen,
}: PageProps & {
  error: string | null
  /** Its other account, who shares it, its split. */
  options: ReactNode
  /** « Fusionner avec la banque », on a planned one (#1904). */
  mergeKey: ReactNode
  onOpen: (detail: Detail) => void
}) {
  const theme = useTheme()
  const category = categories.find(({ id }) => id === fields.categoryId)
  const account = accounts.find(({ id }) => id === fields.accountId)
  // The name is on top: the bank's own words only when they say more.
  const bankWords = item.manual ? null : secondaryLabel(item)
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={ROOM}
    >
      <MoneyCard
        badge={{
          icon: category ? categoryIcon(category.icon) : CircleHelp,
          color: category?.color ?? theme.muted,
        }}
        name={sheetName(item, { ...fields, category: category?.name })}
        rows={<FiledRows {...{ item, fields, category, account, onOpen }} />}
      >
        <AmountLine item={item} fields={fields} onChange={onChange} />
      </MoneyCard>
      {mergeKey}
      <Card style={CARD}>
        {item.manual ? (
          <NameRow
            color={theme.chart1}
            value={fields.label}
            maxLength={200}
            placeholder="Ajouter un nom"
            onChange={(label) => onChange({ label })}
          />
        ) : (
          bankWords && (
            <SettingRow icon={PencilLine} color={theme.chart1}>
              <T size={18} numberOfLines={2} style={{ flex: 1 }}>
                {bankWords}
              </T>
            </SettingRow>
          )
        )}
        <SwitchRow
          icon={Zap}
          color={theme.chart4}
          label="Exceptionnelle"
          value={fields.isOneOff}
          onChange={(isOneOff) => onChange({ isOneOff })}
        />
        <SwitchRow
          icon={Flag}
          color={theme.warning}
          label="À revoir"
          value={fields.needsReview}
          onChange={(needsReview) => onChange({ needsReview })}
        />
        <NoteRow
          color={theme.chart7}
          value={fields.note}
          maxLength={500}
          onChange={(note) => onChange({ note })}
        />
      </Card>
      {options}
      {error && (
        <T
          size={16}
          weight={500}
          color={theme.destructive}
          accessibilityRole="alert"
          style={{ textAlign: 'center' }}
        >
          {error}
        </T>
      )}
    </ScrollView>
  )
}

/** What files it: each opens its page, unless the bank decides it. */
function FiledRows({
  item,
  fields,
  category,
  account,
  onOpen,
}: Pick<PageProps, 'item' | 'fields'> & {
  category: CategoryDto | undefined
  account: AccountDto | undefined
  onOpen: (detail: Detail) => void
}) {
  const theme = useTheme()
  const ownAccount = item.manual && item.paidByContactName === null
  return (
    <>
      <ValueRow
        icon={category ? categoryIcon(category.icon) : CircleHelp}
        color={category?.color ?? theme.muted}
        label="Catégorie"
        value={category?.name ?? 'Sans catégorie'}
        onPress={() => onOpen('category')}
      />
      <ValueRow
        icon={CalendarDays}
        color={theme.chart4}
        label="Jour"
        value={formatCalendarDate(fields.date)}
        onPress={item.manual ? () => onOpen('day') : undefined}
      />
      {(account ?? item.accountName) && (
        <ValueRow
          icon={account ? ACCOUNT_ICONS[account.type].icon : CircleHelp}
          color={
            account ? theme[ACCOUNT_ICONS[account.type].tone] : theme.muted
          }
          label="Compte"
          value={account?.name ?? item.accountName ?? ''}
          onPress={ownAccount ? () => onOpen('account') : undefined}
        />
      )}
    </>
  )
}

/** Its size in the card, smaller for a long amount. */
const sizeOf = (amount: string) => Math.min(50, figureSize(amount))

/** The amount: typed for an entry by hand, the bank's otherwise. */
function AmountLine({
  item,
  fields,
  onChange,
}: Pick<PageProps, 'item' | 'fields' | 'onChange'>) {
  const theme = useTheme()
  if (!item.manual) {
    const amount = formatCents(item.amountCents).replace('-', '−\u202f')
    const size = sizeOf(centsToInput(Math.abs(item.amountCents)))
    return (
      <T
        size={size}
        weight="figure"
        maxFontSizeMultiplier={1}
        style={{
          textAlign: 'center',
          paddingVertical: 2,
          letterSpacing: size * -0.022,
        }}
      >
        {amount}
      </T>
    )
  }
  const shown = groupedAmount(fields.amount)
  const size = sizeOf(shown)
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 2,
      }}
    >
      <AmountSign
        direction={fields.direction}
        fixed={item.splits.length > 0 || item.paidByContactName !== null}
        size={size}
        weight="figure"
        color={theme.foreground}
        against
        onToggle={() =>
          onChange({ direction: fields.direction === 'in' ? 'out' : 'in' })
        }
      />
      <FigureInput
        label="Montant"
        shown={shown}
        size={size}
        onType={(text) => {
          const amount = typedText(typedFigure(shown, text))
          if (amount !== null) onChange({ amount })
        }}
      />
      <T size={size} weight="figure" maxFontSizeMultiplier={1}>
        €
      </T>
    </View>
  )
}

/**
 * The category: a categorized operation has its category's kind, always
 * (#368), so the kind is never asked (#1834).
 */
export function CategoryPage({
  fields,
  moneyIn,
  categories,
  onBack,
  onPicked,
}: Pick<PageProps, 'fields' | 'categories'> & {
  /** Money in: an income or a refund, never a spending. */
  moneyIn: boolean
  onBack: () => void
  /** A category is chosen: back to the editor, or saved at once. */
  onPicked: (change: Partial<EditFields>) => void
}) {
  return (
    <DetailPage title="Catégorie" onBack={onBack}>
      <CategoryPicker
        categories={categories}
        moneyIn={moneyIn}
        value={fields.categoryId || null}
        // Without one, the row keeps its kind and waits in « À revoir ».
        none={{
          chosen: !fields.categoryId,
          onPick: () => onPicked({ categoryId: '' }),
        }}
        onPick={({ id, kind }) => onPicked({ categoryId: id, kind })}
      />
    </DetailPage>
  )
}

export function DayPage({
  fields,
  today,
  onChange,
  onBack,
}: Pick<PageProps, 'fields' | 'onChange'> & {
  today: string
  onBack: () => void
}) {
  return (
    <DetailPage title="Jour" onBack={onBack}>
      <WeekCard
        value={fields.date}
        today={today}
        onChange={(date) => onChange({ date })}
      />
    </DetailPage>
  )
}

export function AccountPage({
  fields,
  accounts,
  onBack,
  onPicked,
}: Pick<PageProps, 'fields' | 'accounts'> & {
  onBack: () => void
  onPicked: (change: Partial<EditFields>) => void
}) {
  const theme = useTheme()
  return (
    <DetailPage title="Compte" onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={fields.accountId}
          onChange={(accountId) => onPicked({ accountId })}
          options={accounts.map(({ id, name, type }) => ({
            value: id,
            label: name,
            icon: ACCOUNT_ICONS[type].icon,
            color: theme[ACCOUNT_ICONS[type].tone],
          }))}
        />
      </Card>
    </DetailPage>
  )
}
