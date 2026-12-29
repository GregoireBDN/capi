import { invitationPage } from '#/lib/invitation'

/**
 * What the iPhone opens Capi with. A file shared by another app (#1640) is
 * no page: `SharedFiles` finds it in the phone's folder, and the page open
 * stays as it is. An invitation's link opens its page with the code in it
 * (#1666). Everything else is an address, left as it came.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string
  initial: boolean
}): string | null {
  if (!path.startsWith('file:')) return invitationPage(path) ?? path
  return initial ? '/' : null
}
