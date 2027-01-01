import {
  Ban,
  ChevronRight,
  Paperclip,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Users,
} from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { shareText } from '@capi/shared/charge-part'
import {
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
  formatPriceChange,
} from '@capi/shared/recurring'
import { nextDate, rowAmount } from '@capi/shared/recurring-page'
import type { RecurringItemDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { Mark } from './Mark'
import { PaidByMark } from './PaidByMark'
import type { PayingAccount } from './PaidByMark'
import { SECTIONS, toneOf } from './sections'

const SMALL = 15.5

/** What a row reads of its amount: « 12,99 € » or « 48,00 € / an ». */
export function amountText(item: RecurringItemDto): string {
  const { amount, unit } = rowAmount(item)
  return unit ? `${amount} / ${unit}` : amount
}

/**
 * The frame of every row of the page (#1878): its mark, its name on two
 * lines at most over a short line, its amount on the right.
 */
function Line({
  label,
  mark,
  name,
  short,
  amount,
  struck = false,
  faded = false,
  opens = false,
  onPress,
}: {
  /** The row in full, for VoiceOver. */
  label: string
  mark: ReactNode
  name: string
  /** Under the name: words, or words and icons. */
  short?: ReactNode
  amount?: string
  struck?: boolean
  /** An inactive series. */
  faded?: boolean
  /** It opens a decision: a ›. */
  opens?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 62,
        gap: 12,
        paddingVertical: 9,
        paddingLeft: 13,
        paddingRight: opens ? 10 : 14,
        flexDirection: 'row',
        alignItems: 'center',
        opacity: faded ? 0.55 : 1,
      }}
    >
      {mark}
      <View style={{ flex: 1, gap: 1 }}>
        <T weight={500} numberOfLines={2}>
          {name}
        </T>
        {typeof short === 'string' ? <Short>{short}</Short> : short}
      </View>
      {amount && (
        <T
          size={18}
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          color={struck ? theme.muted : undefined}
          style={{ textDecorationLine: struck ? 'line-through' : 'none' }}
        >
          {amount}
        </T>
      )}
      {opens && <ChevronRight size={20} color={theme.muted} />}
    </Press>
  )
}

const Short = ({ children }: { children: string }) => {
  const theme = useTheme()
  return (
    <T
      size={SMALL}
      color={theme.muted}
      numberOfLines={1}
      style={{ flexShrink: 1 }}
    >
      {children}
    </T>
  )
}

/** A short line of icons and words, muted. */
const Shorts = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    {children}
  </View>
)

/**
 * What changed, as icons at the end of a row's line (#545); VoiceOver reads
 * the words with the row.
 */
function signalsOf(item: RecurringItemDto, today: string) {
  const end = formatEnd(item, today)
  const endAhead =
    end !== null &&
    item.active &&
    item.nextExpectedDate !== null &&
    item.endedOn !== null &&
    item.nextExpectedDate < item.endedOn
  return {
    price: formatPriceChange(item, today),
    share: shareText(item),
    end: endAhead ? end : null,
    charged: formatChargedAfterEnd(item, today),
  }
}

/**
 * A confirmed item (#545, #1878): its next date, then what changed as
 * icons. Only a charge after the end is in colour: it asks for something.
 * `account` is given when several pay the page's items (#1972).
 */
export function ItemRow({
  item,
  today,
  color,
  account,
  onPress,
}: {
  item: RecurringItemDto
  today: string
  color: string
  account?: PayingAccount
  onPress: () => void
}) {
  const theme = useTheme()
  const next = nextDate(item, today)
  const signals = signalsOf(item, today)
  const Trend = (item.priceChangeCents ?? 0) > 0 ? TrendingUp : TrendingDown
  const amount = amountText(item)
  const spoken = [
    item.name,
    amount,
    next &&
      (next.kind === 'renewal' ? `renouvellement ${next.text}` : next.text),
    signals.price,
    signals.share,
    signals.end,
    signals.charged,
    account && `payé par ${account.name}`,
  ]
  return (
    <Line
      label={spoken.filter(Boolean).join(', ')}
      mark={<PaidByMark item={item} color={color} account={account} />}
      name={item.name}
      amount={amount}
      faded={!item.active}
      onPress={onPress}
      short={
        <Shorts>
          {next?.kind === 'end' && <Ban size={15} color={theme.muted} />}
          {next?.kind === 'renewal' && (
            <RefreshCw size={14} color={theme.muted} />
          )}
          {next && <Short>{next.text}</Short>}
          {signals.price && <Trend size={15} color={theme.muted} />}
          {signals.share && <Users size={15} color={theme.muted} />}
          {signals.end && <Ban size={15} color={theme.muted} />}
          {signals.charged && <TriangleAlert size={15} color={theme.amber} />}
        </Shorts>
      }
    />
  )
}

/**
 * A row of « À vérifier »: the mark, the name, the amount and one short
 * line; a tap opens its decision.
 */
export function DecisionRow({
  item,
  amount,
  line,
  onPress,
}: {
  item: RecurringItemDto
  amount: string
  line: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Line
      label={`${item.name}, ${amount}, ${line}`}
      mark={<Mark item={item} color={theme[toneOf(item)]} />}
      name={item.name}
      short={line}
      amount={amount}
      opens
      onPress={onPress}
    />
  )
}

/**
 * An expense filed under Abonnements that no series follows (#784): its
 * name, its day, the followed item it looks like (« Musicly ? »), its
 * amount.
 */
export function UnfollowedRow({
  name,
  looksLike,
  amount,
  day,
  onPress,
}: {
  name: string
  looksLike: string | null
  amount: string
  day: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Line
      label={[name, looksLike && `peut-être ${looksLike}`, amount, day]
        .filter(Boolean)
        .join(', ')}
      mark={
        <Mark
          item={{ name, icon: null }}
          color={theme[SECTIONS.unfollowed.tone]}
        />
      }
      name={name}
      short={looksLike ? `${day} · ${looksLike} ?` : day}
      amount={amount}
      opens
      onPress={onPress}
    />
  )
}

/**
 * A cancelled item (#270): the amount struck through, ⊘ and the end date, a
 * paperclip when its proof is kept (#948), a warning when it was charged
 * after its end.
 */
export function EndedRow({
  item,
  today,
  onPress,
}: {
  item: RecurringItemDto
  today: string
  onPress: () => void
}) {
  const theme = useTheme()
  const charged = formatChargedAfterEnd(item, today)
  const spoken = [
    item.name,
    formatEnd(item, today),
    item.cancellationProofId && 'preuve de résiliation',
    charged,
  ]
  return (
    <Line
      label={spoken.filter(Boolean).join(', ')}
      mark={<Mark item={item} color={theme[toneOf(item)]} faded />}
      name={item.name}
      amount={amountText(item)}
      struck
      onPress={onPress}
      short={
        <Shorts>
          <Ban size={15} color={theme.muted} />
          {item.endedOn && <Short>{formatDayMonth(item.endedOn, today)}</Short>}
          {item.cancellationProofId && (
            <Paperclip size={15} color={theme.muted} />
          )}
          {charged && <TriangleAlert size={15} color={theme.amber} />}
        </Shorts>
      }
    />
  )
}

/** A series the owner said is not recurring: its name alone. */
export function DismissedRow({
  item,
  onPress,
}: {
  item: RecurringItemDto
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Line
      label={item.name}
      mark={<Mark item={item} color={theme[toneOf(item)]} faded />}
      name={item.name}
      onPress={onPress}
    />
  )
}
