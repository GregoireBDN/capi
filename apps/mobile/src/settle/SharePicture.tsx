import type { TransferRecap } from '@capi/shared/transfer-recap'
import { isAvailableAsync, shareAsync } from 'expo-sharing'
import { Share2 } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { Platform, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { toast } from '#/ui/Toast'
import { RecapPicture } from './RecapPicture'

/** A browser cannot hand a picture of the screen over: that build is for screenshots. */
const CAN_SHARE = Platform.OS !== 'web'

/**
 * The end of the refund (#1213, the owner: « on a partager l’image et
 * l’image en dessous »): « Partager l’image » first, then the picture
 * itself, which is what the phone's share sheet gets. Nothing leaves Capi
 * but through his own share sheet.
 */
export function SharePicture({
  recap,
  name,
}: {
  recap: TransferRecap
  name: string
}) {
  const picture = useRef<ViewInstance>(null)
  const [busy, setBusy] = useState(false)
  async function share() {
    if (busy || !picture.current) return
    setBusy(true)
    haptic.open()
    try {
      const file = await captureRef(picture, {
        format: 'png',
        result: 'tmpfile',
        fileName: 'virement',
      })
      if (!(await isAvailableAsync())) throw new Error('no share sheet')
      await shareAsync(file, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: `Le remboursement pour ${name}`,
      })
    } catch {
      haptic.refused()
      toast({ text: 'L’image n’a pas pu être partagée' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ gap: 12 }}>
      {CAN_SHARE && (
        <Button
          icon={Share2}
          label="Partager l’image"
          busy={busy}
          onPress={() => void share()}
        />
      )}
      <View
        style={{
          borderRadius: 24,
          overflow: 'hidden',
          boxShadow: '0 10px 24px -14px #0f172a66',
        }}
      >
        <RecapPicture ref={picture} recap={recap} name={name} />
      </View>
    </View>
  )
}
