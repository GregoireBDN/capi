import {
  EXPECTED_MAX,
  WRONG_QUESTION_MAX,
  wrongAnswerText,
} from '@capi/shared/wrong-answer'
import { Send } from 'lucide-react-native'
import { useState } from 'react'
import { PanelNote } from '#/envelopes/PanelNote'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'
import { useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { sendFeedback } from './send'
import { WordsField } from './WordsField'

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
  const theme = useTheme()
  const [question, setQuestion] = useState(missed)
  const [expected, setExpected] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  useUnsaved(question !== missed || expected.trim() !== '')

  async function send() {
    if (busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      await sendFeedback({
        kind: 'answer',
        text: wrongAnswerText(question, expected),
      })
      haptic.done()
      toast({ text: 'Merci, c’est envoyé' })
      onBack()
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
      setBusy(false)
    }
  }

  return (
    <>
      <PanelPage
        title="Ça répond à côté"
        back={backTo(onBack, 'Revenir à la conversation')}
        foot={100}
      >
        <WordsField
          label="La question"
          value={question}
          maxLength={WRONG_QUESTION_MAX}
          onChange={setQuestion}
          minHeight={0}
        />
        <WordsField
          label="La bonne réponse"
          placeholder="La bonne réponse serait…"
          value={expected}
          maxLength={EXPECTED_MAX}
          onChange={setExpected}
        />
        <T size={15} color={theme.muted} style={{ textAlign: 'center' }}>
          La réponse de Capi ne part pas
        </T>
      </PanelPage>
      <SaveDock
        icon={Send}
        label="Envoyer"
        onSave={() => void send()}
        busy={busy}
        disabled={!question.trim()}
        above={<PanelNote>{failure}</PanelNote>}
      />
    </>
  )
}
