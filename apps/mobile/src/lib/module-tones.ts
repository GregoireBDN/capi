import { moduleSection } from '@capi/shared/module-settings'
import type { ModuleId } from '@capi/shared/modules'
import type { Tone } from './theme'

/** One colour a section, as in the web app's Réglages › Modules. */
export const SECTION_TONES: readonly Tone[] = [
  'chart5',
  'chart1',
  'chart2',
  'chart3',
  'chart7',
  'chart4',
]

/** The colour of `id`'s section (its parent's for a child). */
export const moduleTone = (id: ModuleId): Tone =>
  SECTION_TONES[moduleSection(id)] ?? 'muted'
