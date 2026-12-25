import {
  BotIcon,
  ClockIcon,
  DatabaseIcon,
  EyeIcon,
  MapPinIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PRIVACY_WORDS } from '@capi/shared/privacy'
import type { PrivacyWords } from '@capi/shared/privacy'
import type { SettingsTone } from '#/components/settings'

export type PrivacyFact = PrivacyWords & {
  icon: LucideIcon
  tone: SettingsTone
}

/** Each fact's icon and colour; its words are shared with the phone app. */
const LOOKS: Record<PrivacyWords['key'], [LucideIcon, SettingsTone]> = {
  what: [DatabaseIcon, 'primary'],
  where: [MapPinIcon, 'info'],
  who: [EyeIcon, 'warning'],
  tracking: [ShieldCheckIcon, 'success'],
  claude: [BotIcon, 'muted'],
  'how-long': [ClockIcon, 'danger'],
}

/** The testers' notice (#552), drawn: `@capi/shared/privacy` has the words. */
export const PRIVACY_FACTS: PrivacyFact[] = PRIVACY_WORDS.map((words) => ({
  ...words,
  icon: LOOKS[words.key][0],
  tone: LOOKS[words.key][1],
}))
