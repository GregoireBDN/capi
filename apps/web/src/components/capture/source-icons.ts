import {
  CameraIcon,
  CloudOffIcon,
  ImageIcon,
  MicIcon,
  SmartphoneNfcIcon,
  SparklesIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CaptureSource } from '#/api/types.gen'

/** How a line was captured, as the disc in front of it. */
export const SOURCE_ICONS: Record<CaptureSource, LucideIcon> = {
  apple_pay: SmartphoneNfcIcon,
  dictation: MicIcon,
  screenshot: ImageIcon,
  photo: CameraIcon,
  claude: SparklesIcon,
  offline: CloudOffIcon,
}
