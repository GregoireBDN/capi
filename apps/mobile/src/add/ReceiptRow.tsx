import {
  Camera,
  FileText,
  Image as ImageIcon,
  Paperclip,
  X,
} from 'lucide-react-native'
import { useState } from 'react'
import { Image, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { SettingRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { pickReceipt, receiptWords } from './receipt'
import type { Receipt, ReceiptSource } from './receipt'

/**
 * « Reçu » (#889): the phone's camera, a photo already taken, or a file (a
 * PDF or a photo); once chosen, its picture with ✕ in their place. Nothing
 * is sent before ✓.
 */
export function ReceiptRow({
  receipt,
  onChange,
  label = 'Reçu',
  removeLabel = 'Retirer le reçu',
}: {
  receipt: Receipt | null
  onChange: (receipt: Receipt | null) => void
  /** What the file is: « Preuve » of a cancellation (#948). */
  label?: string
  removeLabel?: string
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  async function pick(source: ReceiptSource) {
    if (busy) return
    haptic.open()
    setBusy(true)
    try {
      const picked = await pickReceipt(source)
      if (picked === 'denied')
        toast({ text: 'Autorise l’appareil photo dans Réglages › Capi' })
      else if (picked === 'too-big') toast({ text: 'Ce fichier dépasse 10 Mo' })
      else if (picked) onChange(picked)
      if (typeof picked === 'string') haptic.refused()
    } catch {
      haptic.refused()
      toast({ text: 'Impossible d’ouvrir ce fichier' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <SettingRow icon={Camera} color={theme.chart3}>
      <View style={{ flex: 1 }}>
        <T size={18}>{label}</T>
        {receipt && (
          <T size={15.5} color={theme.muted} numberOfLines={1}>
            {receiptWords(receipt)}
          </T>
        )}
      </View>
      {receipt ? (
        <>
          {receipt.type.startsWith('image/') ? (
            <Image
              accessibilityIgnoresInvertColors
              source={{ uri: receipt.uri }}
              style={{ width: 36, height: 46, borderRadius: 8 }}
            />
          ) : (
            <FileText size={26} color={theme.muted} />
          )}
          <RoundKey
            label={removeLabel}
            icon={X}
            onPress={() => {
              haptic.key()
              onChange(null)
            }}
          />
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <RoundKey
            label="Prendre une photo"
            icon={Camera}
            kind="band"
            onPress={() => void pick('camera')}
          />
          <RoundKey
            label="Choisir une photo"
            icon={ImageIcon}
            kind="band"
            onPress={() => void pick('photos')}
          />
          <RoundKey
            label="Choisir un fichier"
            icon={Paperclip}
            kind="band"
            onPress={() => void pick('file')}
          />
        </View>
      )}
    </SettingRow>
  )
}
