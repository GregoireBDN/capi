import {
  Camera,
  CloudOff,
  Image,
  Mic,
  SmartphoneNfc,
  Sparkles,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { CaptureSource } from '@capi/shared/captures'

/** How a line was captured, as the disc in front of it. */
export const SOURCE_ICONS: Record<CaptureSource, LucideIcon> = {
  apple_pay: SmartphoneNfc,
  dictation: Mic,
  screenshot: Image,
  photo: Camera,
  claude: Sparkles,
  offline: CloudOff,
}
