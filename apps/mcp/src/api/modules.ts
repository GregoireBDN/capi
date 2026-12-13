/**
 * The modules the owner switched off (ADR 0013, #982), as the API says
 * (`GET /api/modules`, which tokens may read): their tools are hidden from
 * the list and refused, and a core tool leaves out what they bring. The
 * registry itself lives in `@capi/shared/modules`; the API derives the
 * tools from it, so this server keeps no copy.
 */
import { ApiError, type ApiClient, type Query } from './client.js'
import type { ModulesDto } from './types.js'

/**
 * The tools of the switched-off modules: `every` one while « Assistant
 * IA » is off (#1053, `mcpOff`), since this server is an assistant's way
 * in; none when the API cannot say.
 */
export async function toolsOff(
  api: ApiClient,
  every: readonly string[],
): Promise<ReadonlySet<string>> {
  try {
    const { mcpToolsOff, mcpOff } = await api.get<ModulesDto>('/api/modules')
    return new Set(mcpOff ? every : mcpToolsOff)
  } catch {
    return new Set()
  }
}

/**
 * For a core tool reading a module's route (`.catch(unlessModuleOff(x))`):
 * the route answers 404 while its module is off, then `fallback` stands
 * for it, so the tool still answers with its own part.
 */
export function unlessModuleOff<T>(fallback: T) {
  return (error: unknown): T => {
    if (error instanceof ApiError && error.status === 404) return fallback
    throw error
  }
}

/** GET `path` from a core tool, `fallback` while its module is off. */
export function getUnlessOff<T>(
  api: ApiClient,
  path: string,
  { fallback, query = {} }: { fallback: T; query?: Query },
): Promise<T> {
  return api.get<T>(path, query).catch(unlessModuleOff(fallback))
}
