import { Camera, X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Alert, Platform, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { pickPhoto } from './photo-pick'
import { Press } from './Press'
import { RoundKey } from './RoundKey'
import { toastFailed } from './Toast'

/** Side of the big disc, which its child fills. */
export const PHOTO_DISC = 112

/**
 * The big disc that takes a photo (a contact's, #1227; the account's own,
 * #1580): a tap offers the camera or the library (the camera badge while
 * there is none), the ✕ badge takes it off. The disc itself is its child.
 */
export function PhotoKey({
  shown,
  onChange,
  base,
  children,
}: {
  /** A photo is on the disc. */
  shown: boolean
  /** A `data:` address picked, or null: taken off. */
  onChange: (photo: string | null) => void
  /** What the disc sits on, around the camera badge; a panel by default. */
  base?: string
  children: ReactNode
}) {
  const theme = useTheme()
  async function pick(source: 'camera' | 'photos') {
    try {
      const picked = await pickPhoto(source)
      if (picked === 'denied')
        return toastFailed('Appareil photo bloqué : autorise-le dans Réglages')
      if (picked) onChange(picked)
    } catch {
      haptic.refused()
      toastFailed('Cette image ne s’ouvre pas')
    }
  }
  function ask() {
    haptic.key()
    // A browser only has its file picker: that build is for screenshots.
    if (Platform.OS === 'web') return void pick('photos')
    Alert.alert('Photo', undefined, [
      { text: 'Prendre une photo', onPress: () => void pick('camera') },
      { text: 'Choisir une photo', onPress: () => void pick('photos') },
      { text: 'Annuler', style: 'cancel' },
    ])
  }
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: PHOTO_DISC, height: PHOTO_DISC }}>
        <Press
          accessibilityLabel={shown ? 'Changer la photo' : 'Ajouter une photo'}
          onPress={ask}
        >
          {children}
          {!shown && (
            <View
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.primary,
                borderWidth: 2,
                borderColor: base ?? theme.panel,
              }}
            >
              <Camera size={17} color={theme.onPrimary} />
            </View>
          )}
        </Press>
        {shown && (
          <View style={{ position: 'absolute', top: -8, right: -8 }}>
            <RoundKey
              kind="card"
              label="Retirer la photo"
              icon={X}
              onPress={() => {
                haptic.key()
                onChange(null)
              }}
            />
          </View>
        )}
      </View>
    </View>
  )
}
