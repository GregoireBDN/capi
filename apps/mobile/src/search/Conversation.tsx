import { useEffect, useRef } from 'react'
import { AccessibilityInfo, View } from 'react-native'
import type { LayoutRectangle } from 'react-native'
import {
  isReplaced,
  STATEMENTS_LINK,
  statementsLine,
} from '@capi/shared/conversation'
import type { AssistantReplyDto } from '#/api/types.gen'
import { AnswerBubble } from './AnswerBubble'
import type { BubbleKeys } from './AnswerBubble'
import { AskedBubble } from './AskedBubble'
import type { PickedWord } from './AskedBubble'
import { FilePile } from './FilePile'
import { FilesAnswer } from './FilesAnswer'
import { ListenKey } from './ListenKey'
import { MissedKey } from './MissedKey'
import { NoAnswer, Waiting } from './NoAnswer'
import { spoken } from './spoken'
import { StatementsLine } from './StatementsLine'
import type { CapiTurn } from './use-conversation'
import type { Reading } from './use-reader'

const GAP = 12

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
          {turn.given ? (
            <>
              <FilePile files={turn.given} />
              <FilesAnswer files={turn.given} onOpenLink={keys.onOpenLink} />
            </>
          ) : (
            <>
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
            </>
          )}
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
  if (turn.state === 'asking') return <Waiting />
  return <NoAnswer onRetry={() => keys.onAsk(turn)} />
}
