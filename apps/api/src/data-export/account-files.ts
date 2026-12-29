import { sql, type SQL } from 'drizzle-orm'

/**
 * The archive's files beyond the private tables (#758, GDPR Art. 15): the
 * user's identity data (`compte/`) and their side of the shared tables
 * (`tables/<shared table>.csv`, ADR 0009 § 5). Each query names the user
 * itself (`app_user_id()`): identity tables have no row-level security, and
 * shared tables let both members read a row.
 *
 * Never a hash, a secret, a public key or a credential id; never the other
 * member's private ids (their contact, their receivable) or what they settled
 * on their side. Every column comes out as text; a name ending in `_cents`
 * is written in euros.
 */
export interface ExtraFile {
  path: string
  /** The tables the file reads, for the catalog spec. */
  tables: readonly string[]
  query: SQL
}

export const ME = sql`app_user_id()`

/** Who the user is and how they sign in. */
export function identityFiles(): ExtraFile[] {
  return [
    {
      path: 'compte/profil.csv',
      tables: ['users'],
      query: sql`
        select name, email, created_at::text as signed_up_at,
               email_verified_at::text, role::text, status::text, theme::text,
               last_sign_in_at::text, privacy_notice_seen_at::text,
               terms_accepted_at::text, terms_version::text,
               disabled_at::text, tester_since::text, usage_refused_at::text
          from users where id = ${ME}`,
    },
    {
      path: 'compte/cles-d-acces.csv',
      tables: ['webauthn_credentials'],
      query: sql`
        select name, device_type, backed_up::text, transports::text,
               created_at::text, last_used_at::text
          from webauthn_credentials where user_id = ${ME}
         order by created_at`,
    },
    {
      // Outside accounts that sign in (#896): which, never their id.
      path: 'compte/comptes-lies.csv',
      tables: ['user_identities'],
      query: sql`
        select provider, created_at::text as linked_at, last_used_at::text
          from user_identities where user_id = ${ME}
         order by created_at`,
    },
    {
      // The second step after the password (#566): which ways, never a
      // secret or a code.
      path: 'compte/deuxieme-etape.csv',
      tables: ['totp_factors', 'recovery_codes'],
      query: sql`
        select 'app' as kind, created_at::text, confirmed_at::text as since,
               null::text as used_at
          from totp_factors where user_id = ${ME}
        union all
        select 'recovery_code', created_at::text, null, used_at::text
          from recovery_codes where user_id = ${ME}
         order by 2`,
    },
  ]
}

/** What a tester's use of Capi counted with their name (#1523). */
export function testerFiles(): ExtraFile[] {
  return [
    {
      path: 'compte/temps-dans-capi.csv',
      tables: ['usage_days'],
      query: sql`
        select day::text, platform, seconds::text
          from usage_days where user_id = ${ME}
         order by day, platform`,
    },
    {
      path: 'compte/blocages.csv',
      tables: ['usage_blocks'],
      query: sql`
        select day::text, block, screen, cause, times::text
          from usage_blocks where user_id = ${ME}
         order by day, block, screen, cause`,
    },
  ]
}
