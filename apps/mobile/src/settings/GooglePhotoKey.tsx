import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { askGooglePhoto, takeGooglePhoto } from '#/auth/google'
import { GoogleMark } from '#/auth/GoogleMark'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { smallJpegOf } from '#/ui/photo-pick'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'

const HEIGHT = 44

/**
 * « Photo Google » under the account's disc (#1580, the owner's « seulement
 * sur demande »): Google's page opens in the iPhone's own browser sheet,
 * the picture of the account chosen there comes back, cut to the small
 * square, and is handed to the screen to save. Google is asked for the
 * profile on this trip only, and nothing of it is kept but that picture.
 */
export function GooglePhotoKey({
  onPicked,
}: {
  onPicked: (photo: string) => void
}) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  async function ask() {
    haptic.key()
    setBusy(true)
    try {
      const step = await askGooglePhoto()
      if (step === 'cancelled') return
      if (step === 'failed') throw new Error('no picture')
      onPicked(await smallJpegOf(await takeGooglePhoto(step)))
    } catch {
      haptic.refused()
      toastFailed('Google n’a pas donné de photo')
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ alignItems: 'center' }}>
      <Press
        disabled={busy}
        accessibilityState={{ disabled: busy, busy }}
        onPress={() => void ask()}
        style={{
          minHeight: HEIGHT,
          borderRadius: HEIGHT / 2,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: theme.control,
        }}
      >
        {busy ? (
          <ActivityIndicator size="small" color={theme.muted} />
        ) : (
          <GoogleMark size={18} />
        )}
        <T size={16} weight={600}>
          Photo Google
        </T>
      </Press>
    </View>
  )
}
