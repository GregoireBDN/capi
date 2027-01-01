/**
 * Shared tables (ADR 0009 § 5, #561, #580): rows two users both read, each writing
 * only its own columns. No `user_id`: row-level security, forced, with one
 * `<table>_members` policy on the members' ids. `row-security.ts` refuses to
 * start without it; `owner.spec.ts` checks it.
 */
export const SHARED_TABLES = [
  'contact_links',
  'friend_notices',
  'repayment_requests',
  'shared_claims',
  'shared_object_keys',
] as const
