import { SendIcon } from 'lucide-react'
import { useState } from 'react'
import {
  EXPECTED_MAX,
  WRONG_QUESTION_MAX,
  wrongAnswerText,
} from '@capi/shared/wrong-answer'
import { Textarea } from '@capi/ui'
import { HalfFormSheet, PanelPage } from '#/components/sheets'
import { useSendFeedback } from './send-feedback'

/**
 * « Ça répond à côté » (#1715), a page of the conversation's own panel: a
 * tester reads the question Capi missed, changes it, says what they
 * expected, and sends it. The answer and its figures never go with it.
 */
export function WrongAnswerPage({
  missed,
  onBack,
}: {
  /** The question as it was asked. */
  missed: string
  /** Back to the conversation, sent or not. */
  onBack: () => void
}) {
  const [question, setQuestion] = useState(missed)
  const [expected, setExpected] = useState('')
  const send = useSendFeedback(onBack)
  return (
    <PanelPage>
      <HalfFormSheet
        open
        onClose={onBack}
        title="Ça répond à côté"
        description="La question, et la réponse attendue."
        main={{ icon: SendIcon, label: 'Envoyer' }}
        disabled={!question.trim()}
        loading={send.isPending}
        onSubmit={() =>
          send.mutate({
            kind: 'answer',
            text: wrongAnswerText(question, expected),
            picture: null,
            strokes: [],
          })
        }
      >
        <Textarea
          aria-label="La question"
          value={question}
          maxLength={WRONG_QUESTION_MAX}
          onChange={(event) => setQuestion(event.target.value)}
          className="bg-card resize-none rounded-2xl"
        />
        <Textarea
          aria-label="La bonne réponse"
          placeholder="La bonne réponse serait…"
          value={expected}
          maxLength={EXPECTED_MAX}
          onChange={(event) => setExpected(event.target.value)}
          className="bg-card mt-3 min-h-24 resize-none rounded-2xl"
        />
        <p className="text-muted-foreground mt-2 text-center text-xs">
          La réponse de Capi ne part pas
        </p>
      </HalfFormSheet>
    </PanelPage>
  )
}
