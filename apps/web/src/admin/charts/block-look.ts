import type { UsageBlock } from '@capi/shared/usage'
import {
  CloudAlertIcon,
  DoorOpenIcon,
  FileXIcon,
  KeyRoundIcon,
  PanelBottomCloseIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** A blockage keeps its icon and its colour everywhere. */
export const BLOCK_LOOK: Record<
  UsageBlock,
  { icon: LucideIcon; color: string }
> = {
  statement_refused: { icon: FileXIcon, color: 'var(--chart-2)' },
  welcome_left: { icon: DoorOpenIcon, color: 'var(--chart-7)' },
  sign_in_failed: { icon: KeyRoundIcon, color: 'var(--chart-1)' },
  page_failed: { icon: CloudAlertIcon, color: 'var(--chart-4)' },
  action_failed: { icon: PanelBottomCloseIcon, color: 'var(--chart-5)' },
}
