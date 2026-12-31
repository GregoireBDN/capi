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
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { shareText } from '@capi/shared/charge-part'
import {
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
  formatPriceChange,
} from '@capi/shared/recurring'
import { monthlyShare, nextDate, rowAmount } from '@capi/shared/recurring-page'
import type { RecurringItemDto } from '#/api/types.gen'
import { ink, useTheme } from '#/lib/theme'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { Mark, RowMark } from './Mark'

const SMALL = 15.5

/** What a row reads of its amount: « 12,99 € » or « 48,00 € / an ». */
export function amountText(item: RecurringItemDto): string {
  const { amount, unit } = rowAmount(item)
  return unit ? `${amount} / ${unit}` : amount
}

/** The frame of every row of the page: its mark, two lines, a ›. */
function Line({
  label,
  mark,
  faded = false,
  onPress,
  children,
}: {
  /** The row in full, for VoiceOver. */
  label: string
  mark: ReactNode
  /** An inactive series. */
  faded?: boolean
  onPress: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 64,
        gap: 12,
        paddingVertical: 9,
        paddingLeft: 13,
        paddingRight: 10,
        flexDirection: 'row',
        alignItems: 'center',
        opacity: faded ? 0.55 : 1,
      }}
    >
      {mark}
      <View style={{ flex: 1, gap: 4 }}>{children}</View>
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}

const Name = ({ children, muted }: { children: string; muted?: boolean }) => {
  const theme = useTheme()
  return (
    <T weight={500} numberOfLines={1} color={muted ? theme.muted : undefined}>
      {children}
    </T>
  )
}

/** The amount, whole, then what follows it, which gives way first. */
function AmountLine({
  amount,
  struck = false,
  tint,
  after,
  afterIcon: AfterIcon,
  afterColor,
  strong = false,
  signals,
}: {
  amount: string
  struck?: boolean
  tint?: string
  after?: string | null
  afterIcon?: LucideIcon
  afterColor?: string
  strong?: boolean
  signals?: ReactNode
}) {
  const theme = useTheme()
  const quiet = afterColor ?? theme.muted
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T
        size={SMALL}
        weight={600}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        color={struck ? theme.muted : tint}
        style={{
          flexShrink: 0,
          textDecorationLine: struck ? 'line-through' : 'none',
        }}
      >
        {amount}
      </T>
      {after && (
        <>
          <T size={SMALL} color={theme.muted}>
            ·
          </T>
          {AfterIcon && <AfterIcon size={14} color={quiet} />}
          <T
            size={SMALL}
            weight={strong ? 700 : 400}
            color={quiet}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {after}
          </T>
        </>
      )}
      <View style={{ flex: 1 }} />
      {signals}
    </View>
  )
}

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
 * A confirmed item (#545): its name, a bar of its monthly cost against the
 * page's biggest in its section's colour, its amount and its next date (in
 * that colour when it is soon), and what changed as icons.
 */
export function ItemRow({
  item,
  today,
  color,
  max,
  onPress,
}: {
  item: RecurringItemDto
  today: string
  color: string
  max: number
  onPress: () => void
}) {
  const theme = useTheme()
  const next = nextDate(item, today)
  const signals = signalsOf(item, today)
  const up = (item.priceChangeCents ?? 0) > 0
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
  ]
  const icon = { end: Ban, renewal: RefreshCw }
  return (
    <Line
      label={spoken.filter(Boolean).join(', ')}
      mark={<RowMark item={item} color={color} today={today} />}
      faded={!item.active}
      onPress={onPress}
    >
      <Name>{item.name}</Name>
      <Meter value={monthlyShare(item)} max={max} color={color} height={7} />
      <AmountLine
        amount={amount}
        after={next?.text}
        afterIcon={
          next && next.kind in icon
            ? icon[next.kind as keyof typeof icon]
            : undefined
        }
        afterColor={next?.kind === 'soon' ? ink(color, theme) : undefined}
        strong={next?.kind === 'soon'}
        signals={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            {signals.price &&
              (up ? (
                <TrendingUp size={15} color={theme.amber} />
              ) : (
                <TrendingDown size={15} color={theme.good} />
              ))}
            {signals.share && <Users size={15} color={theme.muted} />}
            {signals.end && <Ban size={15} color={theme.foreground} />}
            {signals.charged && <TriangleAlert size={15} color={theme.amber} />}
          </View>
        }
      />
    </Line>
  )
}

/**
 * A row of « À traiter »: the mark, the name, the amount and one short
 * line; a tap opens its decision.
 */
export function DecisionRow({
  item,
  today,
  color,
  amount,
  line,
  onPress,
}: {
  item: RecurringItemDto
  today: string
  color: string
  amount: string
  line: string
  onPress: () => void
}) {
  return (
    <Line
      label={`${item.name}, ${amount}, ${line}`}
      mark={<RowMark item={item} color={color} today={today} />}
      onPress={onPress}
    >
      <Name>{item.name}</Name>
      <AmountLine amount={amount} after={line} />
    </Line>
  )
}

/**
 * An expense filed under Abonnements that no series follows (#784): its
 * name, the followed item it looks like (« Musicly ? »), its amount and day.
 */
export function UnfollowedRow({
  name,
  color,
  looksLike,
  amount,
  day,
  onPress,
}: {
  name: string
  color: string
  looksLike: string | null
  amount: string
  day: string
  onPress: () => void
}) {
  return (
    <Line
      label={[name, looksLike && `peut-être ${looksLike}`, amount, day]
        .filter(Boolean)
        .join(', ')}
      mark={<Mark item={{ name, icon: null }} color={color} size={44} />}
      onPress={onPress}
    >
      <Name>{looksLike ? `${name} · ${looksLike} ?` : name}</Name>
      <AmountLine amount={amount} after={day} />
    </Line>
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
      mark={<RowMark item={item} color={theme.muted} today={today} faded />}
      onPress={onPress}
    >
      <Name>{item.name}</Name>
      <AmountLine
        amount={amountText(item)}
        struck
        after={item.endedOn ? formatDayMonth(item.endedOn, today) : null}
        afterIcon={Ban}
        signals={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            {item.cancellationProofId && (
              <Paperclip size={15} color={theme.muted} />
            )}
            {charged && <TriangleAlert size={15} color={theme.amber} />}
          </View>
        }
      />
    </Line>
  )
}

/** A series the owner said is not recurring: its name alone. */
export function DismissedRow({
  item,
  today,
  onPress,
}: {
  item: RecurringItemDto
  today: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Line
      label={item.name}
      mark={<RowMark item={item} color={theme.muted} today={today} faded />}
      onPress={onPress}
    >
      <Name muted>{item.name}</Name>
    </Line>
  )
}
