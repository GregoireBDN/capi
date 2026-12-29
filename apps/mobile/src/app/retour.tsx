import { Send } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { useWindowDimensions } from 'react-native'
import { PanelNote } from '#/envelopes/PanelNote'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { CoverPage } from '#/feedback/CoverPage'
import { sendFeedback } from '#/feedback/send'
import { TellPage } from '#/feedback/TellPage'
import type { Words } from '#/feedback/TellPage'
import { forgetPicture, takenPicture } from '#/nav/page-picture'
import { SaveDock } from '#/ui/KeyboardDock'
import { Sheet, useUnsaved } from '#/ui/Sheet'

/**
 * « Un retour » (#1687), a half panel for a tester: the page as a picture,
 * amounts and names covered, what it is about, a few words, « Envoyer ».
 * « Cacher une partie » takes the form's place in the same panel.
 */
export default function FeedbackPanel() {
  const { width, height } = useWindowDimensions()
  const ratio = width / height
  const [{ uri: first, path }] = useState(takenPicture)
  const [uri, setUri] = useState(first)
  const [covering, setCovering] = useState(false)
  const [words, setWords] = useState<Words>({ kind: 'bug', text: '' })
  const said = words.text.trim() !== ''
  const { busy, failure, save } = usePanelSave(useUnsaved(said))
  // The file goes with the panel, or once a flat one took its place.
  useEffect(() => () => forgetPicture(uri), [uri])

  if (covering && uri)
    return (
      <Sheet>
        <CoverPage
          uri={uri}
          ratio={ratio}
          onDone={(flat) => {
            setUri(flat)
            setCovering(false)
          }}
        />
      </Sheet>
    )
  return (
    <Sheet>
      <TellPage
        uri={uri}
        ratio={ratio}
        words={words}
        onWords={setWords}
        onCover={() => setCovering(true)}
      />
      <SaveDock
        icon={Send}
        label="Envoyer"
        onSave={() =>
          void save(
            () => sendFeedback({ ...words, uri, path }),
            'Merci, c’est envoyé',
          )
        }
        busy={busy}
        disabled={!said}
        above={<PanelNote>{failure}</PanelNote>}
      />
    </Sheet>
  )
}
