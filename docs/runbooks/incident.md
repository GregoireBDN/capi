# Security monitoring and incidents (#570)

How the owner learns that Capi is attacked, and what he does then. Part of the public go-live ([ADR 0010](../adr/0010-public-internet.md), #554). Who must be told afterwards (CNIL within 72 h, users) is the [breach procedure](../gdpr/breach.md).

## In short

- The API **counts** security events per kind (sign-in failures and locks, wrong second-step codes, access changes, admin actions, 401 / 403 / 429 / 5xx answers, ids of another user's rows, row-level security refusals) and, past a threshold in 10 minutes, **sends an alert to the owner's phone** through ntfy (`SECURITY_ALERT_URL`). Counts and the server's host name only: never a user, an address, an email, a label or an amount.
- The server checks every 5 minutes that `https://capi.<domain>/api/health` answers and that its certificate has more than 14 days left, and tells healthchecks.io, which alerts when a check fails or when the server goes silent (infra repo).
- In an incident: **close the public edge**, **end every session and token**, **rotate the secrets**, look, restore if needed, then the [breach procedure](../gdpr/breach.md).
- One drill on staging before the public go-live, then one a year: [Drills](#drills).

## What is counted

`apps/api/src/monitoring/security-signals.ts` holds one counter per kind and minute, kept 10 minutes, in the API's memory (lost on restart, on purpose: nothing is stored). `SecurityAlertsJob` checks it every minute.

| Kind                 | Counted where                                                         | Alert from (per 10 min) |
| -------------------- | --------------------------------------------------------------------- | ----------------------- |
| `sign_in_failed`     | a wrong password or an unknown address (`AuthService.checkPassword`)  | 20                      |
| `sign_in_locked`     | an address reaches its 10th attempt (#565)                            | 1                       |
| `second_step_failed` | a wrong code at the second step (#566)                                | 10                      |
| `access_changed`     | a passkey, authenticator, password, token or connection change (#726) | 5                       |
| `admin_action`       | a line of the admin journal (#560)                                    | 1                       |
| `unauthorized`       | any 401 answer (expired sessions answer one before renewing)          | 150                     |
| `forbidden`          | any 403 answer (same-origin check, read-only tokens…)                 | 20                      |
| `rate_limited`       | any 429 answer (per-IP throttle, sign-in waits)                       | 30                      |
| `foreign_id`         | a path names a row of another user (the second lock, #558)            | 5                       |
| `rls_refused`        | Postgres refused a row (`42501`, row-level security)                  | 1                       |
| `server_error`       | any 5xx answer                                                        | 20                      |

A kind that alerted stays quiet one hour, unless it grows tenfold. The phone shows for example:

> **Capi · capi.gbodin.cloud : alerte sécurité**
> 23 échecs de connexion
> en 10 min.
> Aussi : 4 requêtes freinées (429).
> Que faire : docs/runbooks/incident.md

Every alert is also a log line (`Security alert: sign_in_failed=23`), and every 10 minutes the non-zero counts are logged (`Security counts (10 min): …`), so the journal keeps the history even without ntfy: 90 days at most and 10 GB on the host (#760), which is about three weeks in practice (the server's answer, 2026-12-30), so look at an alert within that time. Each user is also told on their own phone about their own sign-in changes (#726); the owner's alert says how many, not whose.

To change a threshold, edit `SECURITY_SIGNAL_RULES` (a PR, like any code).

## Setting up the alerts

The channel is [ntfy](https://ntfy.sh): an app on the phone subscribed to one topic. Either a self-hosted ntfy server (infra repo) or ntfy.sh with a **secret topic name** (anyone who knows the name can read it; the alerts hold counts only). Per server, in `/srv/capi/.env` and `/srv/capi-staging/.env`:

```bash
SECURITY_ALERT_URL=https://ntfy.sh/<topic: 32 random letters, `openssl rand -hex 16`>
SECURITY_ALERT_TOKEN=          # only for a server with access control
```

Then redeploy (or restart the API) and send a test from the server:

```bash
cd /srv/capi && docker compose exec api node dist/monitoring/test-alert.js
# Test alert sent (#570).   →  the phone shows « Capi · … : essai d'alerte »
```

Unset, the API logs `Security alerts go to the logs only (SECURITY_ALERT_URL unset)` at boot. Production and staging may share one topic: the title says which host.

## Outside checks (infra repo)

How they are installed: the infra repo's `docs/runbooks/monitoring.md`. They reach the same phone through ntfy.

- **Capi, staging, the portal and the certificates** (`uptime.timer`, on the VPS, every 5 minutes): two failures in a row are reported to healthchecks.io, which alerts, and alerts again when it comes back. healthchecks.io is outside the VPS: without news for about 15 minutes it alerts too, so a dead server is seen.
- **Certificates**: alert under 14 days left (Caddy renews at 30).
- **Caddy's rate limit** on the public site (#568) answers its own `429`s, which never reach the API: `edge-refusals.timer` alerts past 200 refusals in 10 minutes.
- **At the public go-live** (#579): a Cloudflare Worker also asks for the health page from the internet, which the checks above can't do. Not deployed before.

## In an incident

Do the steps in order; each ends with a check. Write down what you do and when, in a private note (the breach log of the [breach procedure](../gdpr/breach.md#5-record-every-breach)): never in an issue, a PR or a chat outside the project.

### 1. Close the public edge (seconds)

Puts Capi back on the tailnet only, as before ADR 0010: friends lose access, the owner keeps it from his devices.

```bash
ssh ops@vps 'sudo capi-public off'     # infra repo; `capi-public on` reopens
```

Check from a phone **off** Tailscale: `https://capi.<domain>` no longer answers. If the attack comes from inside the tailnet too (a friend's shared node, #550), remove the share in the Tailscale admin console.

### 2. End every session and token (a minute)

Every refresh token (reason `incident`), personal access token and remote MCP connection, and every password reset link still open, for every user. Passwords, passkeys and second steps stay: users sign in again.

```bash
cd /srv/capi && docker compose --profile migrate run --rm migrate node dist/incident/revoke-all.js
# Ended: 7 session token(s), 1 access token(s), 1 remote connection(s), 4 OAuth token(s), 0 reset link(s) (#570).
```

The access JWTs of the ended sessions are refused at once too (#829). Step 3 still changes `JWT_SECRET`, in case the secret itself leaked. To stop every remote MCP client until it is understood, also set `REMOTE_MCP_ENABLED=false` ([remote MCP](remote-mcp.md)).

### 3. Rotate the secrets

Follow the [secrets rotation runbook](secrets-rotation.md): `JWT_SECRET` first (everyone signed out), then whatever may have leaked: `APP_DB_PASSWORD`, `POSTGRES_PASSWORD`, `DATA_ENCRYPTION_KEYS` (if the server or a backup was read), `SMTP_PASSWORD`, `SECURITY_ALERT_URL`'s topic. Server keys (SSH, Tailscale, restic) are in the infra repo's runbooks. Check: `/api/health` is green and the owner can sign in from the tailnet.

### 4. Look

- The API's journal: `journalctl CONTAINER_NAME=capi-api-1 --since '-2h'` (counts, paths, statuses, request ids; never bodies, labels or amounts). `Security alert` and `Security counts` lines give the timeline.
- Who touched the database directly: Réglages › Confidentialité › Accès de Capi (#743) and the pgaudit log (#754).
- The admin journal (`admin_audit`), access tokens' and OAuth calls (`access_token_audit`, `oauth_audit`), sessions (`refresh_tokens`, device and reason).
- Caddy's access log (infra repo) for the client addresses.

### 5. Restore, if data was changed or destroyed

From the last backup before the incident: the infra repo's restore runbook (restic), on a throwaway database first, then production. Data imported since then is imported again by its user (imports are idempotent).

### 6. Reopen and tell

- Fix the cause (a `fix` issue, [`SECURITY.md`](../../SECURITY.md#in-short)), release it, then `capi-public on`.
- The [breach procedure](../gdpr/breach.md): the CNIL **within 72 hours** of being reasonably sure that personal data was touched, the users without delay if the risk to them is high.

## Drills

On **staging** (demo data only), never production. Once before the public go-live, then once a year and after a big change to sign-in.

1. Make sure staging's `.env` has `SECURITY_ALERT_URL` and that `test-alert.js` reaches the phone.
2. From a computer on the tailnet, a burst of 60 wrong sign-ins in a few seconds (a bot without the proof of work of #567):

   ```bash
   for i in $(seq 1 60); do
     curl -s -o /dev/null -w '%{http_code} ' -H 'content-type: application/json' \
       -d "{\"email\":\"drill-$i@example.test\",\"password\":\"wrong-password\"}" \
       https://capi-staging.<domain>/api/auth/login
   done
   ```

   Expect a few `403` (no proof of work), or `401` when the requests are sent in parallel, then `429` (the per-IP throttle). Within 2 minutes the phone shows « Capi · capi-staging… : alerte sécurité », « 5x requêtes freinées (429) ». A spray that solves the proof would show « échecs de connexion » instead (the spec `auth.lockout.http.spec.ts` plays that one).

3. Steps 2 and 3 of [In an incident](#in-an-incident) on staging, timed: `revoke-all.js` with staging's directory (`/srv/capi-staging`) and its project, then a `JWT_SECRET` rotation; the demo user must sign in again.
4. Write the date, what worked and what to fix below; a `fix` issue for each gap.

| Date       | Where   | Alert on the phone                                      | Revoke + rotate                                           | Notes                                                                                                                                                                                                                                                                                                                                               |
| ---------- | ------- | ------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-30 | Staging | Yes, 11 s after the burst (5 failed sign-ins, 55 `429`) | `revoke-all.js` 1 s, new `JWT_SECRET` and API back in 7 s | 60 wrong sign-ins at 07:32:50. `test-alert.js` received from staging and production. The same day, staging's `web` stopped: reported down after 5 min 42 s, up again on the next check; both received. Fixed here: the runbook named `deploy@vps`, which has no sudo, for `capi-public`. Not tried: `capi-public off` during a real opening (#579). |
