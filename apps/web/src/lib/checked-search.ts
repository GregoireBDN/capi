type RawSearch = Record<string, unknown>

/** A check of the address: a function, or a schema (Zod) with `parse`. */
type SearchCheck<T> =
  | ((search: RawSearch) => T)
  | { parse: (search: unknown) => T }

/**
 * Keys the whole app reads from the raw address, on any page, and never
 * shows: `installer` (`lib/pwa/install-allowed.ts`). They stay as typed.
 */
const READ_EVERYWHERE = new Set(['installer'])

/**
 * A route's `validateSearch`, so that the page never sees a value its check
 * refused (#1758). The router lays what the check returns over the raw
 * address (`{ ...raw, ...checked }`): a key the check leaves out keeps its
 * raw value, a key it returns as `undefined` is really dropped. This returns
 * every key of the address the check left out as `undefined`.
 *
 * Every route that reads its address goes through it
 * (`routes/checked-search.test.ts`). A layout that takes a key for its
 * children would be dropped by them: none does today.
 */
export function checkedSearch<T extends object>(
  check: (search: RawSearch) => T,
): (search: RawSearch) => NoInfer<T>
export function checkedSearch<T extends object>(check: {
  parse: (search: unknown) => T
}): (search: RawSearch) => NoInfer<T>
export function checkedSearch<T extends object>(
  check: SearchCheck<T>,
): (search: RawSearch) => T {
  return (search) => {
    const checked =
      typeof check === 'function' ? check(search) : check.parse(search)
    const kept: RawSearch = { ...(checked as RawSearch) }
    for (const key of Object.keys(search)) {
      if (!(key in kept) && !READ_EVERYWHERE.has(key)) kept[key] = undefined
    }
    return kept as T
  }
}
