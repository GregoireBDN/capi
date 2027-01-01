import { ACCOUNT_GLYPHS } from './account-glyphs'
import {
  MODULE_GROUPS,
  MODULE_IDS,
  moduleOfAccountType,
  MODULES,
  moduleStates,
} from './modules'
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
  fuel: 'gas-pump',
  envelopes: 'piggy-bank',
  investments: 'plant',
  pea: ACCOUNT_GLYPHS.brokerage,
  'life-insurance': ACCOUNT_GLYPHS.life_insurance,
  securities: ACCOUNT_GLYPHS.securities,
  crypto: ACCOUNT_GLYPHS.crypto,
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

/** The module whose own page has `id`'s switch, if it is not on the list. */
export const modulePage = (id: ModuleId): ModuleId | undefined =>
  moduleParent(id) ?? (moduleChildren(id).length > 0 ? id : undefined)

/** On the right of a module that has others in it: « 3 activés », « Non ». */
export function childrenOn(id: ModuleId, states: ModuleStates): string {
  if (!states[id]) return 'Non'
  const on = moduleChildren(id).filter((kid) => states[kid]).length
  return on === 0 ? 'Oui' : `${on} activé${on > 1 ? 's' : ''}`
}

/** A module as the API lists it, as these rules read it. */
interface ListedModule {
  id: string
  closed?: boolean
}

/**
 * Whether `id` is closed to the account (`EARLY_MODULES`): only where it
 * would be added, greyed with « Bientôt ». Unknown: open, the API refuses what is not.
 */
export const isModuleClosed = (
  modules: readonly ListedModule[] | null | undefined,
  id: ModuleId,
): boolean => modules?.find((module) => module.id === id)?.closed ?? false

/** The same for a kind of account (`AccountType`): never offered. */
export function isAccountTypeClosed(
  modules: readonly ListedModule[] | null | undefined,
  type: string,
): boolean {
  const module = moduleOfAccountType(type)
  return module !== undefined && isModuleClosed(modules, module)
}

/** The switches as the API lists them, every module answered. */
export const statesOfModules = (
  modules: readonly { id: string; enabled: boolean }[],
): ModuleStates =>
  moduleStates(
    Object.fromEntries(modules.map((state) => [state.id, state.enabled])),
  )

/** What a closed module or kind of account says in place of its key. */
export const SOON = 'Bientôt'

/** What can be chosen first, what is to come after it. */
export const soonLast = <T extends { soon: boolean }>(items: T[]): T[] => [
  ...items.filter(({ soon }) => !soon),
  ...items.filter(({ soon }) => soon),
]
