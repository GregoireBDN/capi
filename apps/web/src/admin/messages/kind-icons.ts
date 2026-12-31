import type { AnnouncementKind } from '@capi/shared/announcements'
import { KeyRoundIcon, PencilIcon, SmartphoneIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export const KIND_ICONS: Record<AnnouncementKind, LucideIcon> = {
  app: SmartphoneIcon,
  code: KeyRoundIcon,
  text: PencilIcon,
}
