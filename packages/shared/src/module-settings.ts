import { MODULE_GROUPS, MODULE_IDS, MODULES, moduleStates } from './modules'
import type { ModuleId, ModuleStates } from './modules'
import type { GlyphName } from './phosphor.gen'
import type { SettingTone } from './settings-list'

/**
 * Each module's icon (#1646, the owner's « icônes Phosphor », 2026-12-29:
 * open source ones, in place of the pictures drawn by hand).
 */
export const MODULE_GLYPHS: Record<ModuleId, GlyphName> = {
  assistant: 'robot',
  subscriptions: 'repeat',
  forecast: 'binoculars',
  'shared-expenses': 'users-three',
  'shared-budget': 'chart-pie-slice',
  fuel: 'gas-pump',
  envelopes: 'piggy-bank',
  investments: 'plant',
  pea: 'chart-bar',
  'life-insurance': 'umbrella',
  securities: 'certificate',
  crypto: 'currency-btc',
  documents: 'vault',
  salary: 'receipt',
  'month-close': 'calendar-check',
  'year-review': 'trophy',
}

/** One colour a section, in `MODULE_GROUPS`' order. */
const TONES: readonly SettingTone[] = ['blue', 'orange', 'green', 'violet']

/** A module's parent on Réglages › Modules: the first module it depends on. */
export const moduleParent = (id: ModuleId): ModuleId | undefined =>
  MODULES[id].dependsOn[0]

/** The sub-modules on `id`'s own page. */
export const moduleChildren = (id: ModuleId): ModuleId[] =>
  MODULE_IDS.filter((other) => moduleParent(other) === id)

/** The section `id` is in (its parent's for a child), -1 without one. */
export function moduleSection(id: ModuleId): number {
  const top = moduleParent(id) ?? id
  return MODULE_GROUPS.findIndex((group) => group.modules.includes(top))
}

/** The colour of `id`'s section (its parent's for a child). */
export const moduleTone = (id: ModuleId): SettingTone =>
  TONES[moduleSection(id)] ?? 'blue'

/** The button under a module that has others in it: « 3 sur 4 ». */
export function childrenOn(id: ModuleId, states: ModuleStates): string {
  const kids = moduleChildren(id)
  return `${kids.filter((kid) => states[kid]).length} sur ${kids.length}`
}

/** The switches as the API lists them, every module answered. */
export const statesOfModules = (
  modules: readonly { id: string; enabled: boolean }[],
): ModuleStates =>
  moduleStates(
    Object.fromEntries(modules.map((state) => [state.id, state.enabled])),
  )
