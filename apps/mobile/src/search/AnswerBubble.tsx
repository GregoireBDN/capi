import { ArrowUpRight, ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Linking, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { ownAskLink } from '@capi/shared/ask-phrases'
import { choicesOf, saidBy, unbroken } from '@capi/shared/conversation'
import { savedLink } from '@capi/shared/prepared-entry'
import { formatBudgetAmount } from '@capi/shared/money'
import { ANSWER_TONE } from '@capi/shared/tones'
import type {
  AssistantGaugeDto,
  AssistantReplyDto,
  AssistantRowDto,
} from '#/api/types.gen'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { useConnected } from '#/assistants/use-connected'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { AnswerFigure } from './AnswerFigure'
import { AnswerRow } from './AnswerRow'
import { AskPill, PillWrap } from './AskPills'
import type { PickedWord } from './AskedBubble'
import { POINT, ROUND } from './bubble'
import type { NamedThing } from './entries'
import { Learnt } from './Learnt'
import { PreparedCard } from './PreparedCard'
import type { CapiAsking, CapiTurn } from './use-conversation'

/** What a bubble may do: ask again, or open a page of Capi. */
export interface BubbleKeys {
  onAsk: (asking: CapiAsking) => void
  /** What the turn prepared was saved (#1675). */
  onSaved: (turn: CapiTurn, page: string) => void
  onOpenLink: (link: NonNullable<AssistantReplyDto['link']>) => void
  /** A row without a page of its own opens the answer's. */
  onOpenRow: (row: AssistantRowDto, link: AssistantReplyDto['link']) => void
  /** The search's own row of a thing: its mark, a shop's in `color`. */
  entryOf: (
    thing: { kind: string; id: string },
    color?: string,
  ) => NamedThing | undefined
}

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
        // Room for a tester's key beside it on a small phone.
        flexShrink: 1,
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

/** Shapes whose keys take the bubble's whole width. */
const WIDE = new Set<AssistantReplyDto['shape']>(['choices', 'claude'])

/** An answer (#1670): a title, a figure, its bar, a few rows; few words. */
export function AnswerBubble({
  turn,
  reply,
  keys,
  word,
  replaced,
}: {
  turn: CapiTurn
  reply: AssistantReplyDto
  keys: BubbleKeys
  /** What it prepared was corrected since. */
  replaced: boolean
  /** Null but for the last question's answer. */
  word: PickedWord | null
}) {
  const { shape, link, rows } = reply
  const figure = shape === 'figure'
  const theme = useTheme()
  const thing = reply.thing ? keys.entryOf(reply.thing) : undefined
  // One colour an answer (#1724): its mark, its chart, its bar, and its rows
  // that have none of their own.
  const color = thing?.color ?? theme[ANSWER_TONE]
  const { prepared } = reply
  if (prepared)
    return (
      <Said wide>
        <PreparedCard
          entry={prepared}
          mark={thing?.mark}
          savedOn={turn.savedOn}
          replaced={replaced}
          onSaved={(page) => keys.onSaved(turn, page)}
          onOpen={(page) => keys.onOpenLink(savedLink(page, prepared))}
        />
      </Said>
    )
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
              reply={reply}
              color={color}
              mark={keys.entryOf(row, color)?.mark}
              // They open what the title opens: nothing without a page.
              onOpen={
                !link && (row.kind === 'fact' || row.kind === 'forecast')
                  ? undefined
                  : () => keys.onOpenRow(row, link)
              }
            />
          ))}
        </View>
      )}
      <Quiet size={15} words={reply.note} top={10} />
      <AnswerKeys turn={turn} reply={reply} keys={keys} word={word} />
      {turn.learnt && <Learnt learnt={turn.learnt} onUndo={word?.onUndo} />}
    </Said>
  )
}

/** What the bubble offers to do, by what kind of answer it is. */
function AnswerKeys({
  turn,
  reply: { shape, choices, link, read },
  keys,
  word,
}: {
  turn: CapiTurn
  reply: AssistantReplyDto
  keys: BubbleKeys
  word: PickedWord | null
}) {
  if (shape === 'choices')
    return (
      <PillWrap>
        {choicesOf<AssistantReplyDto>(turn, choices).map((asking) => (
          <AskPill key={saidBy(asking)} asking={asking} onAsk={keys.onAsk} />
        ))}
      </PillWrap>
    )
  // A figure's name is its key already.
  if (shape === 'figure') return null
  const open = () => link && keys.onOpenLink(link)
  if (shape === 'claude')
    return link && <HandOver question={turn.question} onConnect={open} />
  // The word nothing is called: said once, understood from then on.
  const learns = word !== null && read.unknown !== null
  return (
    <>
      {learns && (
        <LinkKey
          label="Dire ce que c’est"
          icon={null}
          onPress={() => {
            haptic.open()
            word.onLearn()
          }}
        />
      )}
      {link && <LinkKey label={link.label} beside={learns} onPress={open} />}
    </>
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
  const connected = useConnected()
  const link = ownAskLink(question, connected ?? [])
  return (
    <OnceRead read={connected !== null}>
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
    </OnceRead>
  )
}

/** Its place is kept while the assistants are read: the key never changes. */
export function OnceRead({
  read,
  children,
}: {
  read: boolean
  children: ReactNode
}) {
  return (
    <View
      style={{ opacity: read ? 1 : 0 }}
      pointerEvents={read ? 'auto' : 'none'}
    >
      {children}
    </View>
  )
}

export function Quiet({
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
        {unbroken(reply.title)}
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

/** The page where it is done: the bubble's one key. */
export function LinkKey({
  label,
  icon: Icon = ChevronRight,
  beside = false,
  onPress,
}: {
  label: string
  icon?: LucideIcon | null
  /** Under a key that matters more: pale. */
  beside?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const ink = beside ? theme.primary : theme.onPrimary
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        marginTop: beside ? 8 : 14,
        minHeight: 44,
        borderRadius: 22,
        paddingHorizontal: 16,
        gap: 4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: beside ? theme.band : theme.primary,
      }}
    >
      <T size={17} weight={600} color={ink}>
        {label}
      </T>
      {Icon && <Icon size={18} color={ink} />}
    </Press>
  )
}
