import { Camera, Mic, Share, SmartphoneNfc } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { SetupIcon } from '@capi/shared/capture-setup'

/** The icons of « Saisie automatique », the web app's own. */
export const SETUP_ICONS: Record<SetupIcon, LucideIcon> = {
  mic: Mic,
  pay: SmartphoneNfc,
  camera: Camera,
  share: Share,
}
