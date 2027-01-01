import { useEffect, useRef } from 'react'
import { AccessibilityInfo, View } from 'react-native'
import type { LayoutRectangle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import {
  isReplaced,
  STATEMENTS_LINK,
  statementsLine,
} from '@capi/shared/conversation'
import { leftOutWords } from '@capi/shared/conversation-words'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { formatCents } from '@capi/shared/money'
import { entryWords } from '@capi/shared/prepared-entry'
import type { AssistantReplyDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { AnswerBubble, Said } from './AnswerBubble'
import type { BubbleKeys } from './AnswerBubble'
import { AskedBubble } from './AskedBubble'
import type { PickedWord } from './AskedBubble'
import { ListenKey } from './ListenKey'
import { MissedKey } from './MissedKey'
import { StatementsLine } from './StatementsLine'
import type { CapiTurn } from './use-conversation'
import type { Reading } from './use-reader'

const GAP = 12

/** What VoiceOver says of an answer as it comes. */
function spoken({
  title,
  amountCents,
  caption,
  read,
  prepared,
}: AssistantReplyDto): string {
  const entry = prepared && entryWords(prepared)
  const amount = amountCents === null ? null : formatCents(amountCents)
  return [
    title,
    amount,
    caption,
    entry?.kind,
    entry?.figure,
    entry?.under,
    leftOutWords(read.unused),
  ]
    .filter(Boolean)
    .join(', ')
    .replaceAll(HIDDEN_AMOUNT, 'montant masqué')
}

/**
 * The questions and the answers as messages (#1670, the owner's « En
 * bulles », 2026-12-29), the newest over the field.
 */
export function Conversation({
  turns,
  keys,
  word,
  onMissed,
  onNewest,
  reading,
}: {
  turns: readonly CapiTurn[]
  keys: BubbleKeys
  word: PickedWord
  /** Null on a phone without a French voice. */
  reading: Reading | null
  /** A tester's « Ça répond à côté » on the answer of this question. */
  onMissed: (turn: CapiTurn) => void
  /** Where the newest question and its answer are, to bring them in sight. */
  onNewest: (place: LayoutRectangle) => void
}) {
  const last = turns.at(-1)?.reply
  const statements = statementsLine(turns)
  const said = useRef<AssistantReplyDto>(null)
  useEffect(() => {
    if (!last || said.current === last) return
    said.current = last
    AccessibilityInfo.announceForAccessibility(spoken(last))
  }, [last])
  return (
    <View style={{ flexGrow: 1, justifyContent: 'flex-end', gap: GAP }}>
      {turns.map((turn, at) => (
        <View
          key={turn.id}
          style={{ gap: GAP }}
          onLayout={
            at === turns.length - 1
              ? ({ nativeEvent }) => onNewest(nativeEvent.layout)
              : undefined
          }
        >
          {statements?.turnId === turn.id && (
            <StatementsLine
              words={statements.words}
              onOpen={() => keys.onOpenLink(STATEMENTS_LINK)}
            />
          )}
          <AskedBubble
            turn={turn}
            word={at === turns.length - 1 ? word : null}
          />
          <Answer
            turn={turn}
            keys={keys}
            replaced={isReplaced(turns, turn)}
            word={at === turns.length - 1 ? word : null}
            onMissed={onMissed}
            reading={reading}
          />
        </View>
      ))}
    </View>
  )
}

function Answer({
  turn,
  keys,
  word,
  onMissed,
  replaced,
  reading,
}: {
  turn: CapiTurn
  keys: BubbleKeys
  word: PickedWord | null
  replaced: boolean
  reading: Reading | null
  onMissed: (turn: CapiTurn) => void
}) {
  if (turn.reply)
    return (
      // The same question with another word: its old answer fades meanwhile.
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: 8,
          opacity: turn.state === 'asking' ? 0.5 : 1,
        }}
      >
        <AnswerBubble
          turn={turn}
          reply={turn.reply}
          keys={keys}
          word={word}
          replaced={replaced}
        />
        <View style={{ gap: GAP }}>
          {reading && turn.state === 'answered' && (
            <ListenKey
              isReading={reading.id === turn.id}
              onPress={() => reading.toggle(turn)}
            />
          )}
          <MissedKey onPress={() => onMissed(turn)} />
        </View>
      </View>
    )
  if (turn.state === 'asking')
    return (
      <Said delay={300}>
        <View
          accessible
          accessibilityLabel="Un instant"
          style={{ flexDirection: 'row', gap: 5, paddingVertical: 5 }}
        >
          {[0, 1, 2].map((at) => (
            <Dot key={at} at={at} />
          ))}
        </View>
      </Said>
    )
  return (
    <Said>
      <T size={17} weight={600}>
        Pas de réponse.
      </T>
      <TextLink label="Réessayer" onPress={() => keys.onAsk(turn)} />
    </Said>
  )
}

/** One of the three dots of an answer on its way. */
function Dot({ at }: { at: number }) {
  const theme = useTheme()
  const light = useSharedValue(0.25)
  useEffect(() => {
    light.value = withDelay(
      at * 160,
      withRepeat(withTiming(1, { duration: 700 }), -1, true),
    )
  }, [at, light])
  const pulse = useAnimatedStyle(() => ({ opacity: light.value }))
  return (
    <Animated.View
      style={[
        { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.muted },
        pulse,
      ]}
    />
  )
}
