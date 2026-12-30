import {
  BookOpenIcon,
  GlobeIcon,
  LaptopIcon,
  SmartphoneIcon,
  TerminalIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ConnectWay } from '@capi/shared/assistant-steps'

/** Each step's icon (`assistantSteps`, #1788). */
export const WAY_ICONS: Record<ConnectWay, LucideIcon> = {
  mac: LaptopIcon,
  connector: SmartphoneIcon,
  chatgpt: GlobeIcon,
  'gemini-cli': TerminalIcon,
  'gemini-app': GlobeIcon,
  skill: BookOpenIcon,
}
