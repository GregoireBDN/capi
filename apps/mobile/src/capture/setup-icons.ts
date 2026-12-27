import {
  CreditCard,
  Image,
  Inbox,
  KeyRound,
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
  key: KeyRound,
  image: Image,
  share: Share,
  inbox: Inbox,
}
