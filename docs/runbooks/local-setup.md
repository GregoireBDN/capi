# Runbook — local setup and demo data

Moved word for word from `CLAUDE.md` by #626, which keeps a one-line summary of each and links here.

## Environment

Copy `apps/api/.env.example` to `apps/api/.env` and fill in:

- `DATABASE_URL` — PostgreSQL connection string (default targets the dev Docker container)
- `JWT_SECRET` — JWT signing secret; required in production and at least 32 characters (`openssl rand -hex 32`), or the API refuses to boot (#182); outside production an ephemeral one is generated when unset
- `APP_URL` — web app origin (default: `http://localhost:3000`), used in email links and as the CORS origin
- `TRUSTED_PROXIES` — peers allowed to set the client IP through `X-Forwarded-For` (default `loopback,uniquelocal`, see Client IP)
- `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN` — passkeys relying party; empty = `APP_URL`'s host name and origin (see [Passkeys](../domain/auth-and-sessions.md#passkeys-webauthn))
- `USER_TEXT_ENCRYPTION` — labels, notes and names under each user's own key (#746): unset, on outside production and off in production, where the owner turns it on with `true` ([runbook](public-edge.md#each-users-texts-under-their-key-1752)); `true` / `false` decide ([data key](../domain/data-key.md#labels-notes-and-names-under-the-key-b2-746))
- `REMOTE_MCP_ENABLED`, `REMOTE_MCP_PUBLIC_URL`, `REMOTE_MCP_REDIRECT_URIS` — remote MCP OAuth (#78), off by default (see [Remote MCP OAuth](../domain/auth-and-sessions.md#remote-mcp-oauth))

The web app reads two runtime variables (see `apps/web/.env.example`), never exposed to the browser: `API_URL`, the API origin as reached from the web server (default `http://localhost:4000`), and `TRUSTED_PROXIES` (see Client IP).

- SMTP config (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, and the optional `TESTFLIGHT_URL`) — defaults target the dev Mailpit container; in production `SMTP_HOST` is required unless `SMTP_OPTIONAL=true` (#567); see [`docs/domain/emails.md`](../domain/emails.md)
- `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_TOPIC` — Apple's push key for the installed app's notifications (#1501), all four or none; empty locally, the native channel is then off; see [`docs/domain/notifications.md`](../domain/notifications.md#the-installed-app-1501)
- `SECURITY_ALERT_URL`, `SECURITY_ALERT_TOKEN` (optional, #570): the ntfy topic that receives the owner's security alerts; unset in dev, alerts are log lines only ([incident runbook](incident.md))
- Trip km from two addresses (`ROUTING_API_ENABLED`, `ROUTING_API_URL`, #1125) — default to IGN's Géoplateforme `https://data.geopf.fr`, key-less; `false` sends nothing and the km stay to type (see [money owed](../domain/money-owed.md#shared-fuel-963))
- Crypto prices (`PRICE_API_ENABLED`, `PRICE_API_URL`, `PRICE_CACHE_TTL_SECONDS`) — default to the CoinGecko public API with a 10-minute cache (see [Crypto prices](../domain/crypto.md#holdings-and-prices))
- Securities' closing prices (`SECURITY_PRICE_API_KEY`, `SECURITY_PRICE_USER_EMAIL`, #1656) — both or none; empty locally, nothing is called ([daily closing prices](../domain/investments.md#daily-closing-prices-1656))

Never put real credentials or real financial data in `.env.example`.

## Storybook tests

`pnpm test` also runs the Storybook play tests of `@capi/ui` (`apps/ui-docs`, Vitest browser mode, #651), so it needs Playwright's Chromium once per machine: `pnpm --filter @capi/ui-docs exec playwright install chromium`. CI uses the Google Chrome of GitHub's runners instead (`launch.channel` when `CI` is set, in `apps/ui-docs/vitest.config.ts`), so the workflow installs no browser. A play test that follows a link (`href="#"`) reloads the runner's page and silently stops every file after it: prevent the navigation in the story.

## Demo data

**Demo data** (#219, `apps/api/src/database/seed-demo.ts`, logic in `database/demo/`): `pnpm db:demo [--reset | --if-empty]` seeds the default categories, a verified owner `usertest@finances.test` / `usertest` and a second user `amitest@finances.test` (same password, data of their own: neither sees the other, #559; nine invented testers for the [admin site](../domain/admin-site.md), #1683; the demo writes as `capi_app`, so its services see one user at a time) (hashed directly, so the 12-character sign-up rule doesn't apply; sign-in accepts it) and ~14 months of deterministic synthetic data built through the app's own helpers (CIC-format labels, `normalizeLabel`, ordered rules + `categorize`, `computeDedupeHashes`, running balances, one committed `cic_csv` import per account and month, `RecurringService.detect`, one « Prévu » left beside its bank row, to merge by hand, #1904, then one subscription cancelled after its last charge and one ending next month, and two prepaid plans declared from their payment: a 24-month VPS and a 12-month antivirus renewing this month), bank data ending 10 days before today (Europe/Paris). It refuses the `finances` database and `NODE_ENV=production`, except on the staging database named by `DEMO_STAGING_DATABASE` (a `…_staging` name, #421) (`demo/guard.ts`), and without `--reset` a database that already has users or accounts (`--if-empty` keeps it and succeeds instead, for staging deploys); `--reset` truncates every `public` table. Prints counts and the credentials only. Use it for manual and UX checks: `createdb finances_demo`, then with `DATABASE_URL=postgres://user:password@localhost:5432/finances_demo` run `pnpm db:migrate && pnpm db:demo --reset` and start the API (`PRICE_API_ENABLED=false` keeps the seeded crypto prices) and the web app against it; `node dist/database/seed-demo.js` where `tsx` is missing. Keep it in step with the schema when a migration adds data the pages rely on.
