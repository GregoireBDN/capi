import {
  CameraIcon,
  CreditCardIcon,
  DownloadIcon,
  ImageIcon,
  InboxIcon,
  MicIcon,
  PlayIcon,
  ShareIcon,
  SmartphoneIcon,
  SmartphoneNfcIcon,
  TypeIcon,
  ZapIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SetupIcon, SetupTone } from '@capi/shared/capture-setup'

/** The icons of « Saisie automatique », drawn here for the shared words. */
const SETUP_ICONS: Record<SetupIcon, LucideIcon> = {
  zap: ZapIcon,
  card: CreditCardIcon,
  text: TypeIcon,
  play: PlayIcon,
  mic: MicIcon,
  phone: SmartphoneIcon,
  pay: SmartphoneNfcIcon,
  download: DownloadIcon,
  image: ImageIcon,
  camera: CameraIcon,
  share: ShareIcon,
  inbox: InboxIcon,
}

export const SETUP_COLORS: Record<SetupTone, string> = {
  primary: 'var(--primary)',
  chart1: 'var(--chart-1)',
  chart2: 'var(--chart-2)',
  chart3: 'var(--chart-3)',
  chart4: 'var(--chart-4)',
}

export function SetupGlyph({ icon }: { icon: SetupIcon }) {
  const Icon = SETUP_ICONS[icon]
  return <Icon />
}
