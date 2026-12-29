import { PANELS } from '#/nav/panels'

/** Where a shared file is read. */
export const IMPORT = '/import'

const OVER = new Set([...PANELS.map(({ name }) => `/${name}`), '/mois'])

/**
 * How to reach Relevés from the page open when a file is shared (#1640): a
 * half panel is closed first, which asks when something was typed in it; a
 * page of Relevés goes back to it.
 */
export function wayToImport(path: string): 'there' | 'close' | 'back' | 'open' {
  if (path === IMPORT) return 'there'
  if (OVER.has(path)) return 'close'
  return path.startsWith(`${IMPORT}/`) ? 'back' : 'open'
}
