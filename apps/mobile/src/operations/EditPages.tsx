import {
  CalendarDays,
  ChevronLeft,
  CircleHelp,
  Flag,
  PencilLine,
  StickyNote,
  Zap,
} from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, TextInput, View } from 'react-native'
import { pickableCategories } from '@capi/shared/categories'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import type { EditFields } from '@capi/shared/transaction-edit'
import {
  displayLabel,
  KIND_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { typedText } from '#/add/draft'
import { WeekCard } from '#/add/WeekCard'
import type { AccountDto, CategoryDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'
import { RoundKey } from '#/ui/RoundKey'
import { SettingRow, SwitchRow, TextRow, ValueRow } from '#/ui/SettingRow'
import { face, T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'

export type Detail = 'category' | 'day' | 'account'

const TITLES: Record<TransactionKind, string> = {
  expense: 'Modifier la dépense',
  income: 'Modifier le revenu',
  transfer: 'Modifier le virement',
}
/** No category: the row keeps its kind and waits in « À revoir ». */
const NONE = 'none'
/** The room a figure of the amount takes. */
const DIGIT = 22
const ROOM = { padding: 18, paddingTop: 30, paddingBottom: 170, gap: 16 }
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
  onChange,
  onOpen,
}: PageProps & {
  error: string | null
  onOpen: (detail: Detail) => void
}) {
  const theme = useTheme()
  const category = categories.find(({ id }) => id === fields.categoryId)
  const account = accounts.find(({ id }) => id === fields.accountId)
  const ownAccount = item.manual && item.paidByContactName === null
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={ROOM}
    >
      <T size={20} weight={600} accessibilityRole="header">
        {TITLES[fields.kind]}
      </T>
      <AmountLine item={item} fields={fields} onChange={onChange} />
      <Card style={CARD}>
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
      </Card>
      <Card style={CARD}>
        {item.manual ? (
          <TextRow
            icon={PencilLine}
            color={theme.chart1}
            label="Libellé"
            value={fields.label}
            maxLength={200}
            onChange={(label) => onChange({ label })}
          />
        ) : (
          <SettingRow icon={PencilLine} color={theme.chart1}>
            <T size={18} numberOfLines={2} style={{ flex: 1 }}>
              {displayLabel(item)}
            </T>
          </SettingRow>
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
        <TextRow
          icon={StickyNote}
          color={theme.chart7}
          label="Note"
          value={fields.note}
          maxLength={500}
          onChange={(note) => onChange({ note })}
        />
      </Card>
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
      <TextLink
        label="Autres réglages sur le web"
        onPress={() => openWeb('/transactions')}
      />
    </ScrollView>
  )
}

/** The amount: typed for an entry by hand, the bank's otherwise. */
function AmountLine({
  item,
  fields,
  onChange,
}: Pick<PageProps, 'item' | 'fields' | 'onChange'>) {
  const theme = useTheme()
  const look = {
    fontSize: 40,
    fontFamily: face('figure'),
    color: theme.foreground,
  }
  if (!item.manual)
    return (
      <T
        size={40}
        weight="figure"
        tabular
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ textAlign: 'center', paddingVertical: 8 }}
      >
        {formatCents(item.amountCents)}
      </T>
    )
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 2,
      }}
    >
      <T size={40} weight="figure" maxFontSizeMultiplier={TIGHT_TEXT}>
        {fields.direction === 'out' ? '−' : '+'}
      </T>
      <TextInput
        accessibilityLabel="Montant"
        value={fields.amount}
        keyboardType="decimal-pad"
        maxFontSizeMultiplier={TIGHT_TEXT}
        selectTextOnFocus
        onChangeText={(text) => {
          const amount = text === '' ? '' : typedText(text)
          if (amount !== null) onChange({ amount })
        }}
        style={{
          ...look,
          width: Math.max(fields.amount.length, 1) * DIGIT + 8,
          minHeight: 56,
          textAlign: 'center',
        }}
      />
      <T size={40} weight="figure" maxFontSizeMultiplier={TIGHT_TEXT}>
        €
      </T>
    </View>
  )
}

/** A page of the same panel, opened from a line: ‹ goes back to the editor. */
function DetailPage({
  title,
  onBack,
  children,
}: {
  title: string
  onBack: () => void
  children: ReactNode
}) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ ...ROOM, paddingBottom: 60 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <RoundKey
          kind="card"
          label="Retour à l’opération"
          icon={ChevronLeft}
          onPress={() => {
            haptic.key()
            onBack()
          }}
        />
        <T size={22} weight={600} accessibilityRole="header">
          {title}
        </T>
      </View>
      {children}
    </ScrollView>
  )
}

/**
 * The category, by kind: a categorized operation has its category's kind,
 * always (#368), so the kind is chosen here, with its categories.
 */
export function CategoryPage({
  fields,
  categories,
  onChange,
  onBack,
  onPicked,
}: Pick<PageProps, 'fields' | 'categories' | 'onChange'> & {
  onBack: () => void
  /** A category is chosen: back to the editor, or saved at once. */
  onPicked: (change: Partial<EditFields>) => void
}) {
  const theme = useTheme()
  const offered = pickableCategories(categories, fields.categoryId).filter(
    ({ kind }) => kind === fields.kind,
  )
  return (
    <DetailPage title="Catégorie" onBack={onBack}>
      <ChoiceTiles
        options={TRANSACTION_KINDS.map((kind) => ({
          value: kind,
          label: KIND_LABELS[kind],
        }))}
        value={fields.kind}
        // Another kind: its own categories, none chosen yet.
        onChange={(kind) => onChange({ kind, categoryId: '' })}
      />
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={fields.categoryId || NONE}
          onChange={(value) =>
            onPicked({ categoryId: value === NONE ? '' : value })
          }
          options={[
            ...offered.map(({ id, name, icon, color }) => ({
              value: id,
              label: name,
              icon: categoryIcon(icon),
              color: color ?? theme.muted,
            })),
            {
              value: NONE,
              label: 'Sans catégorie',
              note: 'Reste à revoir',
              icon: CircleHelp,
              color: theme.muted,
            },
          ]}
        />
      </Card>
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
