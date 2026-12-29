/**
 * What the iPhone opens Capi with. A file shared by another app (#1640) is
 * no page: `SharedFiles` finds it in the phone's folder, and the page open
 * stays as it is. Everything else is an address, left as it came.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string
  initial: boolean
}): string | null {
  if (!path.startsWith('file:')) return path
  return initial ? '/' : null
}
