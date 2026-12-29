import type { InvitationPreviewDto } from '#/api/types.gen'

const CODE = 'capi.invitation'

/**
 * Reads the invitation code from the link's fragment (`#code=…`, #546): a
 * fragment never reaches a server, so no log holds it. Removed from the
 * address bar at once, so it is not left in the history either. Kept for
 * this tab only: the friend leaves for TestFlight and comes back to a page
 * the phone may have loaded again (#1693).
 */
export function readInvitationCode(): string | null {
  if (typeof window === 'undefined') return null
  const code = new URLSearchParams(window.location.hash.slice(1)).get('code')
  if (!code) return sessionStorage.getItem(CODE)
  sessionStorage.setItem(CODE, code)
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname,
  )
  return code
}

/** Once the account is made, or the code refused. */
export function forgetInvitationCode() {
  sessionStorage.removeItem(CODE)
}

/** Whether « Installer l'app » is offered: never on Android, it is TestFlight's. */
export function installsTheApp(
  invitation: InvitationPreviewDto,
): invitation is InvitationPreviewDto & { installUrl: string } {
  return invitation.installUrl !== null && !/Android/.test(navigator.userAgent)
}
