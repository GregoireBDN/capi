/** What the admin sees of a pending invitation: never the code or its hash. */
export interface InvitationView {
  id: string
  name: string
  /** Null for a shared link nobody gave an email to yet (#1693). */
  email: string | null
  /** Made to be shared by the admin, not emailed by Capi (#1693). */
  shared: boolean
  createdAt: string
  expiresAt: string
  /** `pending` until it expires; used ones are gone (the user is active). */
  state: 'pending' | 'expired'
}

/**
 * A new or resent invitation. An emailed one's link is never returned: only
 * the invited person receives it, so the admin can't open it (#546). A link
 * to share is answered here, once: the admin is who sends it (#1693).
 */
export interface IssuedInvitation {
  invitation: InvitationView
  /** Whether the email went out (false without SMTP, or when it failed). */
  emailed: boolean
  link: string | null
}

/** What the sign-up page shows from a valid code. */
export interface InvitationPreview {
  /** Null for a shared link: the page asks for it (#1693). */
  email: string | null
  name: string
  invitedBy: string | null
  /** They will be a tester (#1523): the page says what is counted. */
  tester: boolean
  /** TestFlight's public link (`TESTFLIGHT_URL`), once there is one (#1666). */
  installUrl: string | null
}

export function toView(
  row: {
    id: string
    name: string
    email: string | null
    firstName: string | null
    createdAt: Date
    expiresAt: Date
  },
  now: Date,
): InvitationView {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    shared: row.firstName !== null,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    state: row.expiresAt <= now ? 'expired' : 'pending',
  }
}
