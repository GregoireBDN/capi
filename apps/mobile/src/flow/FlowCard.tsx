import { FLOW_TITLE } from '@capi/shared/money-flow'
import { Download, Image } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import type { ViewInstance } from 'react-native'
import type { MoneyFlowDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { sharePicture } from '#/lib/share-picture'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { KeyPair } from '#/ui/KeyPair'
import { Press } from '#/ui/Press'
import { toastFailed } from '#/ui/Toast'
import { FlowPaper, FlowPreview } from './FlowPicture'
import { openPicture } from './open'

const PAD = 14

/**
 * The whole flow as a small picture (#1552, the owner's « Image puis
 * liste »), the web's own: a tap or « Voir l’image » shows it full screen,
 * « Télécharger » hands it to the phone's share sheet.
 */
export function FlowCard({ data }: { data: MoneyFlowDto }) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const [sending, setSending] = useState(false)
  const show = () => openPicture(data.month)
  return (
    <View style={{ gap: 11 }}>
      <Press
        sink={0.98}
        accessibilityLabel="Voir l’image du schéma"
        onPress={show}
      >
        <Card style={{ padding: PAD }}>
          <View
            style={{ minHeight: 1 }}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          >
            {width > 0 && (
              <FlowPreview data={data} theme={theme} width={width} />
            )}
          </View>
        </Card>
      </Press>
      <KeyPair>
        <Button
          compact
          kind="card"
          icon={Image}
          label="Voir l’image"
          onPress={show}
        />
        <Button
          compact
          kind="card"
          icon={Download}
          label="Télécharger"
          busy={sending}
          onPress={() => {
            haptic.open()
            setSending(true)
          }}
        />
      </KeyPair>
      {sending && <Sent data={data} onDone={() => setSending(false)} />}
    </View>
  )
}

/** The picture at its full size, beside the screen while it is taken. */
function Sent({ data, onDone }: { data: MoneyFlowDto; onDone: () => void }) {
  const paper = useRef<ViewInstance>(null)
  const done = useRef(onDone)
  useEffect(() => {
    // Once it is laid out and drawn.
    const drawn = setTimeout(() => {
      void sharePicture(paper, {
        fileName: `ou-va-largent-${data.month}`,
        title: FLOW_TITLE,
      }).then((shared) => {
        if (!shared) toastFailed('Image pas partagée, réessaie')
        done.current()
      })
    }, 120)
    return () => clearTimeout(drawn)
  }, [data])
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: 0, left: -5000 }}
    >
      <FlowPaper ref={paper} data={data} />
    </View>
  )
}
