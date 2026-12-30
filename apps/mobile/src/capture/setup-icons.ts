import {
  Camera,
  CreditCard,
  Download,
  Image,
  Inbox,
  Mic,
  Play,
  Share,
  Smartphone,
  SmartphoneNfc,
  Type,
  Zap,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { SetupIcon } from '@capi/shared/capture-setup'

/** The icons of « Saisie automatique », the web app's own. */
export const SETUP_ICONS: Record<SetupIcon, LucideIcon> = {
  zap: Zap,
  card: CreditCard,
  text: Type,
  play: Play,
  mic: Mic,
  phone: Smartphone,
  pay: SmartphoneNfc,
  download: Download,
  image: Image,
  camera: Camera,
  share: Share,
  inbox: Inbox,
}
