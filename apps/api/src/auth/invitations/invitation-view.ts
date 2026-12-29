/** What the admin sees of a pending invitation: never the code or its hash. */
export interface InvitationView {
  id: string
  name: string
  email: string
  createdAt: string
  expiresAt: string
  /** `pending` until it expires; used ones are gone (the user is active). */
  state: 'pending' | 'expired'
}

/**
 * A new or resent invitation. Its link is never returned: only the invited
 * person receives it, by email, so the admin can never open it (#546).
 */
export interface IssuedInvitation {
  invitation: InvitationView
  /** Whether the email went out (false without SMTP, or when it failed). */
  emailed: boolean
}

/** What the sign-up page shows from a valid code. */
export interface InvitationPreview {
  email: string
  name: string
  invitedBy: string | null
  /** They will be a tester (#1523): the page says what is counted. */
  tester: boolean
}

export function toView(
  row: {
    id: string
    name: string
    email: string
    createdAt: Date
    expiresAt: Date
  },
  now: Date,
): InvitationView {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    state: row.expiresAt <= now ? 'expired' : 'pending',
  }
}
