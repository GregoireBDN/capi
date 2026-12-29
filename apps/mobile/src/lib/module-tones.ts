import { moduleTone as toneOfModule } from '@capi/shared/module-settings'
import type { ModuleId } from '@capi/shared/modules'
import type { SettingTone } from '@capi/shared/settings-list'
import type { Tone } from './theme'

/** The app's colour for each tone of Réglages, the web's own. */
export const SETTING_TONES: Record<SettingTone, Tone> = {
  blue: 'primary',
  violet: 'chart7',
  orange: 'chart2',
  green: 'done',
}

/** The colour of `id`'s section (its parent's for a child). */
export const moduleTone = (id: ModuleId): Tone =>
  SETTING_TONES[toneOfModule(id)]
