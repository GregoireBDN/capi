/**
 * « Ça répond à côté » (#1715): the question a tester sends, on purpose, when
 * the assistant's answer misses it. The question and what they expected,
 * never the answer nor a figure of it. The web's and the phone app's.
 */

import { ASSISTANT_QUESTION_MAX } from './ask-capi'
import type { ConversationReply, Turn } from './conversation'
import { piecesOf } from './conversation-words'
import { FEEDBACK_TEXT_MAX } from './feedback'

const EXPECTED = '\n\nAttendu : '

/** Room for a question and the one it goes on from. */
export const WRONG_QUESTION_MAX = ASSISTANT_QUESTION_MAX * 2
export const EXPECTED_MAX =
  FEEDBACK_TEXT_MAX - WRONG_QUESTION_MAX - EXPECTED.length

/** « Et en octobre ? » says nothing without the question before it. */
const GOES_ON = /^et\b/i

/** A question as its bubble shows it, the changed word in it. */
const bubbleWords = <TReply extends ConversationReply>(turn: Turn<TReply>) =>
  (turn.choice
    ? `${turn.question} › ${turn.choice.label}`
    : piecesOf(turn)
        .map(({ text }) => text)
        .join('')
  ).replaceAll('\u00a0', ' ')

/** The question of `turn`, after the one it goes on from. */
export function missedQuestion<TReply extends ConversationReply>(
  turns: readonly Turn<TReply>[],
  turn: Turn<TReply>,
): string {
  const lines = [bubbleWords(turn)]
  // Files given in between (#1676) say nothing of it.
  const asked = turns.filter(({ given }) => !given)
  for (let at = asked.indexOf(turn); at > 0 && GOES_ON.test(lines[0]); at--)
    lines.unshift(bubbleWords(asked[at - 1]))
  return lines.join('\n').slice(-WRONG_QUESTION_MAX)
}

/** What is sent: the question, then what they expected, if they said it. */
export const wrongAnswerText = (question: string, expected: string): string =>
  [question.trim(), expected.trim()].filter(Boolean).join(EXPECTED)
