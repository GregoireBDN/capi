import { centsToInput } from '@capi/shared/amounts'
import { amountOf, lineError } from '@capi/shared/repayment-form'
import type { RepaymentLine, RepaymentTicks } from '@capi/shared/repayment-form'
import { ArrowRight, CalendarClock, Check } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { RepaymentContactDto, RepaymentOptionsDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { AmountBox, NARROW } from '#/operations/AmountBox'
import { shortCents } from '#/owed/format'
import { PersonDisc } from '#/owed/PersonDisc'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

type Line = RepaymentLine<string>

/** A line not ticked steps back. */
const DIM = 0.45

/**
 * One person of « Je rembourse » (#1261, the owner's « Une carte par
 * personne »): what is owed beside the name; open, it goes down with each
 * tick (« 60 € → 15 € ») and their lines follow.
 */
export function RepaymentPerson({
  contact,
  direction,
  lines,
  ticks,
  paidCents,
  onOpen,
  onToggle,
  onType,
}: {
  contact: RepaymentContactDto
  direction: RepaymentOptionsDto['direction']
  /** Their lines when this person is the one open. */
  lines: readonly Line[] | null
  ticks: RepaymentTicks
  /** What the ticks repay of what is open. */
  paidCents: number
  onOpen: () => void
  onToggle: (key: string) => void
  onType: (key: string, text: string) => void
}) {
  const theme = useTheme()
  const left = Math.max(0, contact.owedCents - paidCents)
  const tone = direction === 'i_owe' ? theme.amber : theme.good
  const ink = left > 0 ? tone : paidCents > 0 ? theme.good : theme.muted
  return (
    <Card style={{ padding: 6 }}>
      <Press
        sink={0.98}
        accessibilityState={{ expanded: lines !== null }}
        accessibilityLabel={`${contact.name}, ${shortCents(left)}`}
        onPress={() => {
          haptic.key()
          onOpen()
        }}
        style={{
          minHeight: 60,
          gap: 12,
          paddingHorizontal: 8,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <PersonDisc name={contact.name} size={44} />
        <T size={19} weight={700} numberOfLines={1} style={{ flex: 1 }}>
          {contact.name}
        </T>
        {paidCents > 0 && (
          <>
            <T
              size={15.5}
              tabular
              color={theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ textDecorationLine: 'line-through' }}
            >
              {shortCents(contact.owedCents)}
            </T>
            <ArrowRight size={16} color={theme.muted} />
          </>
        )}
        {left === 0 && paidCents > 0 && (
          <Check size={16} color={ink} strokeWidth={3} />
        )}
        <T
          size={18}
          weight={600}
          tabular
          color={ink}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {shortCents(left)}
        </T>
      </Press>
      {lines?.map((line) => (
        <LineRow
          key={line.key}
          line={line}
          ticks={ticks}
          onToggle={() => onToggle(line.key)}
          onType={(text) => onType(line.key, text)}
        />
      ))}
    </Card>
  )
}

/** A line to tick; ticked, its amount can be typed to pay only a part of it. */
function LineRow({
  line,
  ticks,
  onToggle,
  onType,
}: {
  line: Line
  ticks: RepaymentTicks
  onToggle: () => void
  onType: (text: string) => void
}) {
  const theme = useTheme()
  const tight = useWindowDimensions().width <= NARROW
  const on = ticks.checked.has(line.key)
  const cents = on ? amountOf(line, ticks) : line.leftCents
  const wrong = lineError(line, ticks)
  const partial = on && cents !== line.leftCents
  return (
    <View
      style={{
        minHeight: 56,
        gap: 8,
        paddingHorizontal: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Press
        sink={0.98}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${line.label}, ${line.charge ? 'prévu, ' : ''}${shortDay(line.date)}, ${shortCents(line.leftCents)}`}
        onPress={() => {
          haptic.key()
          onToggle()
        }}
        style={{
          flex: 1,
          minHeight: 48,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <LineBody line={line} on={on} partial={partial} wrong={wrong} />
      </Press>
      {on && !line.charge ? (
        <AmountBox
          tight={tight}
          label={`Montant pour ${line.label}`}
          value={ticks.texts[line.key] ?? centsToInput(line.leftCents)}
          onChange={onType}
        />
      ) : (
        <T
          size={17}
          tabular
          color={on ? theme.foreground : theme.muted}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ paddingRight: 6 }}
        >
          {shortCents(line.leftCents)}
        </T>
      )}
    </View>
  )
}

/** The tick, the category's disc, the name and what is said under it. */
function LineBody({
  line,
  on,
  partial,
  wrong,
}: {
  line: Line
  on: boolean
  /** Ticked for less than what is left on it. */
  partial: boolean
  wrong: boolean
}) {
  const theme = useTheme()
  const day = shortDay(line.date)
  const under = partial
    ? `sur ${shortCents(line.leftCents)}`
    : line.charge
      ? `Prévu · ${day}`
      : day
  const icon =
    line.charge && !line.icon ? CalendarClock : categoryIcon(line.icon ?? null)
  const opacity = on ? 1 : DIM
  return (
    <>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on ? theme.primary : theme.track,
        }}
      >
        {on && <Check size={15} color={theme.onPrimary} strokeWidth={3} />}
      </View>
      <Disc
        size={30}
        icon={icon}
        color={line.color ?? null}
        style={{ opacity }}
      />
      <View style={{ flex: 1, opacity }}>
        <T size={17} numberOfLines={1}>
          {line.label}
        </T>
        <T
          size={14.5}
          numberOfLines={1}
          color={wrong ? theme.destructive : theme.muted}
        >
          {under}
        </T>
      </View>
    </>
  )
}
