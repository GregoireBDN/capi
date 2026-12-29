import { sql, type SQL } from 'drizzle-orm'
import { SESSION_MAX_LIFETIME_MS } from '#/auth'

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

const ME = sql`app_user_id()`

/** `'from'` or `'to'`: which side of a shared row the user is on. */
const side = (from: string) =>
  sql`case when ${sql.identifier(from)} = ${ME} then 'from' else 'to' end`

export function extraFiles(now: Date): ExtraFile[] {
  const sessionStart = new Date(now.getTime() - SESSION_MAX_LIFETIME_MS)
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
    {
      // Sessions still open, one per refresh-token family (#217).
      path: 'compte/sessions.csv',
      tables: ['refresh_tokens'],
      query: sql`
        select device, sign_in_method, signed_in_at::text,
               last_used_at::text, expires_at::text
          from (
            select max(device) as device, max(sign_in_method) as sign_in_method,
                   coalesce(max(authenticated_at), min(created_at)) as signed_in_at,
                   max(created_at) as last_used_at,
                   max(expires_at) filter (where revoked_at is null) as expires_at,
                   bool_or(revoked_at is null and expires_at > ${now.toISOString()}::timestamptz) as live
              from refresh_tokens where user_id = ${ME}
             group by family_id
          ) f
         where live and signed_in_at > ${sessionStart.toISOString()}::timestamptz
         order by last_used_at desc`,
    },
    {
      // What a tester's use of Capi counted with their name (#1523).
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
    {
      path: 'compte/jetons-d-acces.csv',
      tables: ['personal_access_tokens'],
      query: sql`
        select name, scope::text, created_at::text, expires_at::text,
               last_used_at::text, revoked_at::text
          from personal_access_tokens where user_id = ${ME}
         order by created_at`,
    },
    {
      path: 'compte/claude.csv',
      tables: ['oauth_grants', 'oauth_clients'],
      query: sql`
        select c.client_name, g.scope::text, g.resource,
               g.created_at::text, g.expires_at::text,
               g.last_used_at::text, g.revoked_at::text
          from oauth_grants g join oauth_clients c on c.id = g.client_id
         where g.user_id = ${ME}
         order by g.created_at`,
    },
    {
      // What each access token and Claude grant called: the route only.
      path: 'compte/journal-des-acces.csv',
      tables: ['access_token_audit', 'oauth_audit'],
      query: sql`
        select created_at::text as at, source, method, route,
               status_code::text
          from (
            select a.created_at, t.name as source, a.method, a.route,
                   a.status_code
              from access_token_audit a
              join personal_access_tokens t on t.id = a.token_id
             where t.user_id = ${ME}
            union all
            select a.created_at, c.client_name, a.method, a.route,
                   a.status_code
              from oauth_audit a
              join oauth_grants g on g.id = a.grant_id
              join oauth_clients c on c.id = g.client_id
             where g.user_id = ${ME}
          ) j
         order by created_at`,
    },
    {
      // The asker typed the other's email; the other sees their own.
      path: 'tables/contact_links.csv',
      tables: ['contact_links'],
      query: sql`
        select id::text, created_at::text, updated_at::text,
               ${side('from_user_id')} as my_side,
               (case when from_user_id = ${ME} then from_contact_id
                     else to_contact_id end)::text as my_contact_id,
               case when from_user_id = ${ME} then to_email end as to_email,
               accepted_at::text
          from contact_links
         where from_user_id = ${ME} or to_user_id = ${ME}
         order by created_at, id`,
    },
    {
      path: 'tables/shared_claims.csv',
      tables: ['shared_claims'],
      query: sql`
        select id::text, created_at::text, updated_at::text, link_id::text,
               ${side('from_user_id')} as my_side, noted_by::text,
               (case when from_user_id = ${ME} then from_receivable_id
                     else to_receivable_id end)::text as my_receivable_id,
               title, booked_on::text, amount_cents::text, state::text,
               dispute_note,
               (case when from_user_id = ${ME} then from_repaid_cents
                     else to_repaid_cents end)::text as my_repaid_cents,
               from_forgiven_cents::text as forgiven_cents
          from shared_claims
         where from_user_id = ${ME} or to_user_id = ${ME}
         order by created_at, id`,
    },
    {
      path: 'tables/repayment_requests.csv',
      tables: ['repayment_requests'],
      query: sql`
        select id::text, created_at::text, link_id::text,
               ${side('from_user_id')} as my_side, claim_ids::text,
               notified_at::text
          from repayment_requests
         where from_user_id = ${ME} or to_user_id = ${ME}
         order by created_at, id`,
    },
    {
      path: 'tables/friend_notices.csv',
      tables: ['friend_notices'],
      query: sql`
        select id::text, created_at::text, kind::text,
               ${side('from_user_id')} as my_side, link_id::text,
               claim_id::text, budget_id::text, notified_at::text
          from friend_notices
         where from_user_id = ${ME} or to_user_id = ${ME}
         order by created_at, id`,
    },
    {
      path: 'tables/shared_budgets.csv',
      tables: ['shared_budgets'],
      query: sql`
        select id::text, created_at::text, updated_at::text,
               case when first_user_id = ${ME} then 'first'
                    else 'second' end as my_side,
               (case when first_user_id = ${ME} then first_contact_id
                     else second_contact_id end)::text as my_contact_id,
               joined_at::text
          from shared_budgets
         where first_user_id = ${ME} or second_user_id = ${ME}
         order by created_at, id`,
    },
    {
      // Both members write the lines and their targets.
      path: 'tables/shared_budget_lines.csv',
      tables: ['shared_budget_lines'],
      query: sql`
        select l.id::text, l.created_at::text, l.updated_at::text,
               l.budget_id::text, l.name, l.icon, l.color,
               l.position::text
          from shared_budget_lines l
          join shared_budgets b on b.id = l.budget_id
         where b.first_user_id = ${ME} or b.second_user_id = ${ME}
         order by l.budget_id, l.position, l.id`,
    },
    {
      path: 'tables/shared_budget_targets.csv',
      tables: ['shared_budget_targets'],
      query: sql`
        select t.id::text, t.created_at::text, t.updated_at::text,
               t.budget_id::text, t.line_id::text,
               t.effective_from::text,
               t.monthly_target_cents::text
          from shared_budget_targets t
          join shared_budgets b on b.id = t.budget_id
         where b.first_user_id = ${ME} or b.second_user_id = ${ME}
         order by t.line_id, t.effective_from`,
    },
    {
      // The user's own months and spending; the other member's stay theirs.
      path: 'tables/shared_budget_months.csv',
      tables: ['shared_budget_months'],
      query: sql`
        select id::text, created_at::text, updated_at::text,
               budget_id::text, month::text, status, data_until::text,
               synced_at::text
          from shared_budget_months
         where member_user_id = ${ME}
         order by budget_id, month`,
    },
    {
      path: 'tables/shared_budget_spending.csv',
      tables: ['shared_budget_spending'],
      query: sql`
        select s.id::text, s.created_at::text, s.updated_at::text,
               s.budget_id::text, s.month_id::text, s.line_id::text,
               s.booked_on::text, s.amount_cents::text, s.label
          from shared_budget_spending s
          join shared_budget_months m on m.id = s.month_id
         where m.member_user_id = ${ME}
         order by s.booked_on, s.id`,
    },
  ]
}

/**
 * Tables with no file of their own, with why (#758). Every other table of
 * the catalog is a private table, a shared table or read by `extraFiles`;
 * the spec checks it.
 */
export const NOT_EXPORTED: Record<string, string> = {
  // Wallet sync state (private tables).
  crypto_bitcoin_scans: 'progress of the wallet sync, rebuilt by the next one',
  crypto_bitcoin_scan_addresses:
    'balances read address by address by the wallet sync, rebuilt by it',
  // Global reference data, nobody's: `tables/securities.csv` holds those the
  // user's rows name.
  securities: 'global reference data; those the user holds are exported',
  crypto_prices: 'public market prices, nobody’s data',
  crypto_price_history: 'public market prices, nobody’s data',
  // Secrets and one-time codes: a hash, never readable.
  password_reset_tokens: 'one-time code hashes, valid one hour',
  email_verification_tokens: 'one-time code hashes',
  webauthn_challenges: 'one-time passkey challenges, valid minutes',
  email_sign_in_codes: 'one-time code hashes, valid ten minutes (#566)',
  oauth_authorization_codes: 'one-time code hashes, valid minutes',
  oauth_tokens: 'token hashes; the grant is in compte/claude.csv',
  user_keys: 'the data key pair, only wrapped: unreadable outside Capi (#745)',
  shared_object_keys:
    'shared objects’ keys, only sealed to each member: unreadable outside Capi (#750)',
  user_key_wrappers:
    'the data key wrapped by the password, passkeys and recovery key (#745)',
  password_sign_in_attempts:
    'per address typed, a keyed hash and a count, gone within 24 hours (#565)',
  invitations:
    'the code hash of the invitation; its use is the sign-up date in compte/profil.csv',
  // The instance's, the same for every user.
  usage_counts:
    'how many testers opened a page in a week, with nothing that says who (#1523)',
  admin_audit: 'the admin’s journal of the instance, ids only',
  database_accesses: 'the instance’s database access log, no user data',
  instance_claim: 'whether the instance ever had an account',
  web_push_keys: 'the server’s Web Push key pair',
}
