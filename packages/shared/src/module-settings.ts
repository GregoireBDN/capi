import { MODULE_GROUPS, MODULE_IDS, MODULES, moduleStates } from './modules'
import type { ModuleId, ModuleStates } from './modules'

/** A module's parent on Réglages › Modules: the first module it depends on. */
export const moduleParent = (id: ModuleId): ModuleId | undefined =>
  MODULES[id].dependsOn[0]

/** The sub-modules drawn under `id`. */
export const moduleChildren = (id: ModuleId): ModuleId[] =>
  MODULE_IDS.filter((other) => moduleParent(other) === id)

/** The section `id` is in (its parent's for a child), -1 without one. */
export function moduleSection(id: ModuleId): number {
  const top = moduleParent(id) ?? id
  return MODULE_GROUPS.findIndex((group) => group.modules.includes(top))
}

/** The switches as the API lists them, every module answered. */
export const statesOfModules = (
  modules: readonly { id: string; enabled: boolean }[],
): ModuleStates =>
  moduleStates(
    Object.fromEntries(modules.map((state) => [state.id, state.enabled])),
  )
