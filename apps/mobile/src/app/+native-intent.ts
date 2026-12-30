import { fileHanded, isFileAddress } from '#/filing/handed'
import { invitationPage } from '#/lib/invitation'
import { keepVerifyLink, verifyLinkToken } from '#/lib/verify-link'

/**
 * What the iPhone opens Capi with. A file shared by another app (#1640) is
 * no page: its address is kept for `SharedFiles`, which gathers it once the
 * session is open (#1768), and the page open stays as it is. An invitation's link opens its page with the code in it
 * (#1666). The link that verifies an address is kept for the waiting screen,
 * which sends it from the app's session (#1747); signed out, the sign-in
 * comes first. Everything else is an address, left as it came.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string
  initial: boolean
}): string | null {
  if (isFileAddress(path)) {
    fileHanded(path)
    return initial ? '/' : null
  }
  const toVerify = verifyLinkToken(path)
  if (toVerify === null) return invitationPage(path) ?? path
  keepVerifyLink(toVerify)
  return '/verification'
}
