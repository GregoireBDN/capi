/**
 * The version of the terms of use (`/conditions`, #571) a new account
 * accepts (#761): the day they last changed, as `YYYY-MM-DD`. Bump it in the
 * PR that changes the terms, with `LEGAL_UPDATED_ON` in
 * `apps/web/src/components/legal/controller.ts`: everyone who accepted an
 * older one is shown the change once at their next visit
 * (`POST /api/profile/terms`). A change to the privacy policy alone keeps it.
 */
export const TERMS_VERSION = '2026-12-05'
