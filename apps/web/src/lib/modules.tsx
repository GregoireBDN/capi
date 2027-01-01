import { createContext, useContext } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type {
  QueryKey,
  UseQueryOptions,
  UseQueryResult,
} from '@tanstack/react-query'
import {
  isAccountTypeClosed,
  isModuleClosed,
} from '@capi/shared/module-settings'
import { moduleOfAccountType } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { ModuleStateDto } from '#/api/types.gen'

/**
 * The signed-in user's modules (ADR 0013, #982), read once per navigation
 * by the authenticated layout (`routes/_app.tsx`) and given to every page:
 * navigation, dashboard, notifications and the core screens that show a
 * module's part hide what a switched-off module brings. A switch hides,
 * never recomputes: nothing here changes a figure.
 */
const ModulesContext = createContext<readonly ModuleStateDto[] | null>(null)

/** Gives the user's modules to the pages (the authenticated layout). */
export const ModulesProvider = ModulesContext.Provider

/** Whether the module is on in `modules`; unknown states count as on. */
export function isModuleOn(
  modules: readonly ModuleStateDto[] | null,
  id: ModuleId,
): boolean {
  return modules?.find((state) => state.id === id)?.enabled ?? true
}

/**
 * Whether each module is on for the signed-in user. Unknown (the API could
 * not say, or outside the layout as in a component's test): on, so the page
 * answers for itself.
 */
export function useModules(): (id: ModuleId) => boolean {
  const modules = useContext(ModulesContext)
  return (id) => isModuleOn(modules, id)
}

/**
 * Every module's state as the layout read it (Réglages › Modules, #981);
 * null when the API could not say.
 */
export function useModuleStates(): readonly ModuleStateDto[] | null {
  return useContext(ModulesContext)
}

/** Whether `id` is on for the signed-in user (see `useModules`). */
export function useModuleOn(id: ModuleId): boolean {
  return isModuleOn(useContext(ModulesContext), id)
}

/**
 * Whether a module is closed to this account (`EARLY_MODULES`): not shown,
 * not even as a switch.
 */
export function useModuleClosed(): (id: ModuleId) => boolean {
  const modules = useContext(ModulesContext)
  return (id) => isModuleClosed(modules, id)
}

/** The same for a kind of account, where its module need not be on yet. */
export function useAccountTypeClosed(): (type: string) => boolean {
  const modules = useContext(ModulesContext)
  return (type) => isAccountTypeClosed(modules, type)
}

/**
 * Whether a kind of account (`AccountType`) is shown (#983): one of a
 * switched-off module (PEA, Assurance vie, Compte-titres, Crypto, Épargne
 * salariale under Placements) is not offered, its accounts leave the lists
 * and their pages close; their values keep counting.
 */
export function useAccountTypeShown(): (type: string) => boolean {
  const isOn = useModules()
  return (type) => {
    const module = moduleOfAccountType(type)
    return module === undefined || isOn(module)
  }
}

/**
 * Its children only while module `id` is on (#982): a core screen's part
 * of a module, written once where it is placed.
 */
export function ModuleGate({
  id,
  children,
}: {
  id: ModuleId
  children: ReactNode
}) {
  return useModuleOn(id) ? children : null
}

/**
 * `useQuery` for a module's route read by a core screen (#982): it never
 * runs while the module is off (its route answers 404 then).
 */
export function useModuleQuery<
  TQueryData,
  TData = TQueryData,
  TKey extends QueryKey = QueryKey,
>(
  id: ModuleId,
  options: UseQueryOptions<TQueryData, Error, TData, TKey>,
): UseQueryResult<TData> {
  const on = useModuleOn(id)
  return useQuery({ ...options, enabled: on && options.enabled !== false })
}

/**
 * The parts of a transaction's row and editor that belong to a module
 * (ADR 0013, #982), by their key: they leave while it is off; what they
 * hold stays.
 */
const PART_MODULES: Readonly<Record<string, ModuleId>> = {
  // The editor's rows (`EditOptionRows`).
  share: 'shared-expenses',
  debt: 'shared-expenses',
  repaid: 'shared-expenses',
  repay: 'shared-expenses',
  prepaid: 'subscriptions',
  envelope: 'envelopes',
  fillCar: 'fuel',
  // The row's flags (`RowFlags`).
  shares: 'shared-expenses',
  repayment: 'shared-expenses',
  expected: 'subscriptions',
  receipt: 'documents',
}

/** `parts` (rows, flags: anything with a `key`) without those of the modules that are off. */
export function useModuleParts<T>(parts: readonly T[]): T[] {
  const isOn = useModules()
  return parts.filter((part) => {
    const key =
      typeof part === 'object' && part !== null && 'key' in part
        ? part.key
        : null
    const module = typeof key === 'string' ? PART_MODULES[key] : undefined
    return module === undefined || isOn(module)
  })
}

/**
 * `Component` drawn only while module `id` is on (#982): what a module
 * gives the core screens, gated once beside the component.
 */
export function withModule<TProps extends object>(
  id: ModuleId,
  Component: ComponentType<TProps>,
): ComponentType<TProps> {
  function Gated(props: TProps) {
    return useModuleOn(id) ? <Component {...props} /> : null
  }
  Gated.displayName = `withModule(${id})`
  return Gated
}
