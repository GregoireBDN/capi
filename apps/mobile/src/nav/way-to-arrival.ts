import { PANELS } from '#/nav/panels'

/** « Documents importés », over the whole app. */
export const ARRIVAL = '/importes'

const OVER = new Set([...PANELS.map(({ name }) => `/${name}`), '/mois'])

/**
 * How to reach « Documents importés » from the page open when a file is
 * shared (#1640): a half panel is closed first, which asks when something
 * was typed in it; any other page stays under it.
 */
export function wayToArrival(path: string): 'there' | 'close' | 'open' {
  if (path === ARRIVAL) return 'there'
  return OVER.has(path) ? 'close' : 'open'
}
