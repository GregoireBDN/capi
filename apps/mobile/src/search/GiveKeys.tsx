import { Camera, FileText, Image, Paperclip } from 'lucide-react-native'
import { useRef } from 'react'
import { View } from 'react-native'
import { GIVE_FILE } from '@capi/shared/given-files'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'
import { CAMERA_DENIED, pickPhotos } from '#/lib/pick-photos'
import { useTheme } from '#/lib/theme'
import { PILL } from '#/ui/FieldPill'
import { Press } from '#/ui/Press'
import { toastFailed } from '#/ui/Toast'
import { Pill, PillLine } from './AskPills'

const KEY = 44
/** Seen once it is open, clear of the words beside it. */
const DISC = 34

/** The clip at the field's start (#1676), in the magnifier's place. */
export function GiveKey({
  open,
  onPress,
}: {
  open: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const beside = (KEY - PILL.icon) / 2
  return (
    <Press
      sink={0.9}
      accessibilityLabel={GIVE_FILE}
      accessibilityState={{ expanded: open }}
      onPress={() => {
        haptic.key()
        onPress()
      }}
      style={{
        width: KEY,
        height: KEY,
        // Its icon is where the magnifier was.
        marginLeft: -beside,
        marginRight: -beside,
        borderRadius: KEY / 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: DISC,
          height: DISC,
          borderRadius: DISC / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: open ? `${theme.primary}1f` : undefined,
        }}
      >
        <Paperclip size={PILL.icon} color={theme.primary} />
      </View>
    </Press>
  )
}

/** Where the file comes from, over the field: as on a receipt (#889). */
export function GivePills({
  onGive,
}: {
  onGive: (files: readonly PickedFile[]) => void
}) {
  const busy = useRef(false)
  const give = async (pick: () => Promise<PickedFile[] | 'denied'>) => {
    // The iPhone shows one picker at a time.
    if (busy.current) return
    busy.current = true
    try {
      const picked = await pick()
      if (picked !== 'denied') return onGive(picked)
      haptic.refused()
      toastFailed(CAMERA_DENIED)
    } catch {
      haptic.refused()
      toastFailed('Impossible d’ouvrir ce fichier')
    } finally {
      busy.current = false
    }
  }
  return (
    <PillLine>
      <Pill
        icon={FileText}
        label="Fichier"
        onPress={() => void give(() => pickFiles('documents'))}
      />
      <Pill
        icon={Image}
        label="Photos"
        onPress={() => void give(() => pickPhotos('photos', true))}
      />
      <Pill
        icon={Camera}
        label="Caméra"
        onPress={() => void give(() => pickPhotos('camera'))}
      />
    </PillLine>
  )
}
