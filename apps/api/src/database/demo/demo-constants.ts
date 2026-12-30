import { adminAddress } from '#/user/user.schema'

/** The demo's users, invitation and span (#219). */

export const DEMO_EMAIL = 'usertest@finances.test'
export const DEMO_PASSWORD = 'usertest'
export const DEMO_NAME = 'Compte démo'
/**
 * The demo's admin account (#704): no data, the Utilisateurs page only,
 * same password. Created beside the demo owner, as a real sign-up does.
 */
export const DEMO_ADMIN_EMAIL = adminAddress(DEMO_EMAIL)
/**
 * A second demo user (#559), with the same password: the two never see
 * each other's data, which staging shows by signing in as each.
 */
export const DEMO_FRIEND = {
  email: 'amitest@finances.test',
  name: 'Ami démo',
  seed: 0x5eed_2027,
} as const
/**
 * The example account of « Voir un exemple » (#1538): the same synthetic
 * figures under dice of their own, on every instance, production too. No
 * password: nobody signs in to it (`role = 'example'`, database rules); a
 * signed-in user reads it through the example pass. `.invalid` never
 * receives mail (RFC 2606).
 */
export const EXAMPLE_USER = {
  email: 'exemple@capi.invalid',
  name: 'Lou',
  seed: 0x5eed_1538,
  example: true,
} as const
/**
 * The demo friend accepted older terms (#761), so a preview shows the
 * « Conditions mises à jour » sheet once when signing in as them.
 */
export const DEMO_FRIEND_TERMS_VERSION = '2026-12-04'

/**
 * A pending invitation from the demo owner (#546), so a preview can try the
 * invited friend's sign-up page: invitations go by email only and previews
 * send none. Demo databases only; its code is public on purpose.
 */
export const DEMO_INVITATION = {
  email: 'invitetest@finances.test',
  name: 'Invitée démo',
  code: 'demo-invitation',
} as const
/**
 * A link to share (#1693): `/inscription#code=demo-lien` opens the page with
 * the guest's first name, on a preview too. Public on purpose, like the above.
 */
export const DEMO_SHARED_LINK = {
  firstName: 'Camille',
  code: 'demo-lien',
} as const
/** Days the demo invitation stays valid (a real one: 7). */
export const DEMO_INVITATION_DAYS = 30

/** Months of history before the current one. */
export const DEMO_MONTHS = 14
/** Days between the last bank row and today. */
export const DATA_LAG_DAYS = 10

/** Checking balance before the first demo row. */
export const CHECKING_OPENING_CENTS = 700_000

/** The owner's dice; `DEMO_FRIEND` has its own. */
export const PRNG_SEED = 0x5eed_2026
