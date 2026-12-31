import { CameraIcon, MicIcon, ShareIcon, SmartphoneNfcIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SetupIcon, SetupTone } from '@capi/shared/capture-setup'

/** The icons of « Saisie automatique », drawn here for the shared words. */
const SETUP_ICONS: Record<SetupIcon, LucideIcon> = {
  mic: MicIcon,
  pay: SmartphoneNfcIcon,
  camera: CameraIcon,
  share: ShareIcon,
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
