import { ArrowUpRight, ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Linking, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { ownAskLink } from '@capi/shared/ask-phrases'
import { currentMonth } from '@capi/shared/calendar'
import { choicesOf, saidBy } from '@capi/shared/conversation'
import { formatBudgetAmount, formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { ANSWER_TONE } from '@capi/shared/tones'
import type {
  AssistantGaugeDto,
  AssistantReplyDto,
  AssistantRowDto,
} from '#/api/types.gen'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { useAccesses } from '#/assistants/use-accesses'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { AnswerFigure } from './AnswerFigure'
import { AskPill, PillWrap } from './AskPills'
import { OperationMark } from './entries'
import type { NamedThing } from './entries'
import type { CapiAsking, CapiTurn } from './use-conversation'

/** What a bubble may do: ask again, or open a page of Capi. */
export interface BubbleKeys {
  onAsk: (asking: CapiAsking) => void
  onOpenLink: (link: NonNullable<AssistantReplyDto['link']>) => void
  onOpenRow: (row: AssistantRowDto) => void
  /** The search's own row of a thing: its mark, a shop's in `color`. */
  entryOf: (
    thing: { kind: string; id: string },
    color?: string,
  ) => NamedThing | undefined
}

const ROUND = 22
/** The corner towards the one who speaks. */
const POINT = 6

/** Capi's bubble: on the left, white, its corner towards the field. */
export function Said({
  wide = false,
  delay = 0,
  children,
}: {
  wide?: boolean
  /** Shows only when what it waits for takes a moment. */
  delay?: number
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <Animated.View
      entering={FadeInDown.duration(200).delay(delay)}
      style={{
        alignSelf: 'flex-start',
        width: wide ? '88%' : undefined,
        maxWidth: '88%',
        padding: 16,
        borderRadius: ROUND,
        borderBottomLeftRadius: POINT,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      {children}
    </Animated.View>
  )
}

/** The user's bubble: on the right, blue. */
export function Asked({ turn }: { turn: CapiTurn }) {
  const theme = useTheme()
  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      style={{
        alignSelf: 'flex-end',
        maxWidth: '82%',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: ROUND,
        borderBottomRightRadius: POINT,
        backgroundColor: theme.primary,
      }}
    >
      <T size={18} color={theme.onPrimary}>
        {saidBy(turn)}
      </T>
    </Animated.View>
  )
}

/** Shapes whose keys take the bubble's whole width. */
const WIDE = new Set<AssistantReplyDto['shape']>(['choices', 'claude'])

/** An answer (#1670): a title, a figure, its bar, a few rows; few words. */
export function AnswerBubble({
  turn,
  reply,
  keys,
}: {
  turn: CapiTurn
  reply: AssistantReplyDto
  keys: BubbleKeys
}) {
  const { shape, link, rows } = reply
  const figure = shape === 'figure'
  const theme = useTheme()
  const thing = reply.thing ? keys.entryOf(reply.thing) : undefined
  // One colour an answer (#1724): its mark, its chart, its bar, and its rows
  // that have none of their own.
  const color = thing?.color ?? theme[ANSWER_TONE]
  return (
    <Said wide={figure || rows.length > 0 || WIDE.has(shape)}>
      <Title
        reply={reply}
        mark={thing?.mark}
        onOpen={figure && link ? () => keys.onOpenLink(link) : undefined}
      />
      <AnswerFigure reply={reply} color={color} />
      {reply.gauge && <Gauge gauge={reply.gauge} color={color} />}
      {rows.length > 0 && (
        <View style={{ marginTop: 8 }}>
          {rows.map((row) => (
            <AnswerRow
              key={`${row.kind}-${row.id}`}
              row={row}
              mark={
                row.kind === 'operation' ? (
                  <OperationMark color={color} />
                ) : (
                  keys.entryOf(row, color)?.mark
                )
              }
              onOpen={() => keys.onOpenRow(row)}
            />
          ))}
        </View>
      )}
      <Quiet size={15} words={reply.note} top={10} />
      {shape === 'choices' && (
        <PillWrap>
          {choicesOf<AssistantReplyDto>(turn, reply.choices).map((asking) => (
            <AskPill key={saidBy(asking)} asking={asking} onAsk={keys.onAsk} />
          ))}
        </PillWrap>
      )}
      {shape === 'claude' && link && (
        <HandOver
          question={turn.question}
          onConnect={() => keys.onOpenLink(link)}
        />
      )}
      {!figure && shape !== 'claude' && link && (
        <LinkKey label={link.label} onPress={() => keys.onOpenLink(link)} />
      )}
    </Said>
  )
}

/**
 * The question in the user's own assistant (#1673): typed there, sent by
 * them. None connected yet, the key goes where one is.
 */
function HandOver({
  question,
  onConnect,
}: {
  question: string
  onConnect: () => void
}) {
  const { states, reading } = useAccesses()
  const link = ownAskLink(
    question,
    states.flatMap(({ connected, assistant }) =>
      connected ? [assistant.id] : [],
    ),
  )
  return (
    // Its place is kept while the assistants are read: the key never changes.
    <View
      style={{ opacity: reading ? 0 : 1 }}
      pointerEvents={reading ? 'none' : 'auto'}
    >
      <Quiet
        size={16}
        top={6}
        words={
          link
            ? 'Votre question y sera déjà écrite.'
            : 'Branchez-le à Capi une fois, il aura vos chiffres.'
        }
      />
      {link ? (
        <LinkKey
          label={`Ouvrir ${link.label}`}
          icon={ArrowUpRight}
          onPress={() => {
            haptic.open()
            void Linking.openURL(link.href)
          }}
        />
      ) : (
        <LinkKey label="Brancher Claude" onPress={onConnect} />
      )}
    </View>
  )
}

function Quiet({
  words,
  size,
  top,
}: {
  words: string | null
  size: number
  top: number
}) {
  const theme = useTheme()
  if (!words) return null
  return (
    <T size={size} color={theme.muted} style={{ marginTop: top }}>
      {words}
    </T>
  )
}

/** The mark and the name; a figure's opens the page that has it all. */
function Title({
  reply,
  mark,
  onOpen,
}: {
  reply: AssistantReplyDto
  mark?: ReactNode
  onOpen?: () => void
}) {
  const theme = useTheme()
  const row = { flexDirection: 'row', alignItems: 'center', gap: 10 } as const
  const inside = (
    <>
      {reply.shape === 'claude' ? (
        <AssistantLogo id="claude" size={40} />
      ) : (
        mark
      )}
      <T size={17} weight={600} style={{ flexShrink: 1 }}>
        {reply.title}
      </T>
    </>
  )
  if (!onOpen) return <View style={row}>{inside}</View>
  return (
    <Press
      sink={0.98}
      hitSlop={6}
      accessibilityLabel={`${reply.title}, ouvrir ${reply.link?.label}`}
      onPress={onOpen}
      style={row}
    >
      {inside}
      <ChevronRight
        size={21}
        color={theme.muted}
        style={{ marginLeft: 'auto' }}
      />
    </Press>
  )
}

function Gauge({ gauge, color }: { gauge: AssistantGaugeDto; color: string }) {
  const theme = useTheme()
  const { usedCents, totalCents } = gauge
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <Meter
        value={usedCents}
        max={totalCents}
        color={usedCents > totalCents ? theme.over : color}
      />
      <T size={16} color={theme.muted} tabular>
        {`${formatBudgetAmount(usedCents)} sur ${formatBudgetAmount(totalCents)}`}
      </T>
    </View>
  )
}

function AnswerRow({
  row,
  mark,
  onOpen,
}: {
  row: AssistantRowDto
  mark?: ReactNode
  onOpen: () => void
}) {
  const theme = useTheme()
  const amount = row.amountCents === null ? null : formatCents(row.amountCents)
  return (
    <Press
      sink={0.98}
      onPress={onOpen}
      style={{
        minHeight: 48,
        gap: 10,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {mark}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={17} weight={500} numberOfLines={1}>
          {row.name}
        </T>
        {row.date && (
          <T size={14} color={theme.muted}>
            {formatShortDay(row.date, currentMonth().slice(0, 4))}
          </T>
        )}
      </View>
      {amount && (
        <T
          size={17}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 0 }}
        >
          {amount}
        </T>
      )}
    </Press>
  )
}

/** The page where it is done: the bubble's one key. */
function LinkKey({
  label,
  icon: Icon = ChevronRight,
  onPress,
}: {
  label: string
  icon?: LucideIcon
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        marginTop: 14,
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 16,
        gap: 4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <T size={17} weight={600} color={theme.onPrimary}>
        {label}
      </T>
      <Icon size={18} color={theme.onPrimary} />
    </Press>
  )
}
