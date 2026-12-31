# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. Read the **Domain rules** and **Workflow conventions** before touching any import, transaction or stats code.

It keeps the product, the non-negotiable rules, the workflow, the commands and the architecture, one line and a link each. Each feature's details live in [`docs/domain/`](docs/domain/README.md), one file per domain: read it before changing the feature, and update it (not this file) when a feature changes. The methods live in the skills of `.claude/skills/` (#691): `capi-design` before any screen, `capi-pr` for commits and pull requests, `capi-migration` for any schema change, `capi-verif` before calling a change done, `capi-propre` before a refactor or when a file grows, `capi-securite` for a security finding, `capi-import` for a file format, `capi-mcp-outil` for an MCP tool, `capi-appli` for the Expo app, `capi-ticket` for issues, `/capi-release` for a production release; every skill and budget at a glance in [`docs/ai/README.md`](docs/ai/README.md) (`pnpm ai:inventory`, #694). Budget: 25 KB (`scripts/check-claude-md.mjs`, run by `pnpm lint`, #626, #692).

## Product vision

**Capi** (named « Finances » until #464: the packages are `@capi/*` and the images `capi-*`; the compose projects, server folders, URLs and databases still say `finances`, renamed or kept as decided in [`docs/runbooks/rename.md`](docs/runbooks/rename.md)) is a single-user, self-hosted personal finance tracker. The owner imports bank CSV exports and statements; transactions are parsed, deduplicated, normalized and categorized automatically. Dashboards show:

- all accounts and net worth;
- monthly income, expenses and savings;
- budget vs target per category;
- subscriptions and fixed costs (auto-detected recurring transactions);
- savings and investments (PEA, life insurance, employee savings, crypto);
- an end-of-month forecast.

It is prototyped locally first, then deployed on a VPS and used from the phone as a PWA, reachable only through Tailscale until the public go-live of [ADR 0010](docs/adr/0010-public-internet.md) (accepted, #554): then only `capi.<domain>` is public, the admin, staging and previews stay on the tailnet, and sign-up stays by invitation. Today there is exactly one user: no public sign-up, no third-party analytics. A few invited users, each seeing only their own data and what they choose to share, are being built (#538, [ADR 0009](docs/adr/0009-several-users.md)); sign-up stays invitation only.

## Domain rules

These rules are non-negotiable. Code, tests and reviews must enforce them. Each section's details are in its linked file.

### Several users (ADR 0009, #538)

- **Every private row names its owner** (#555): `user_id` (`ownerColumn()`), composite foreign keys `(x_id, user_id)`, unique keys starting with `user_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY` with its `<table>_owner` policy; `database/schema/owner.spec.ts` fails otherwise. Only global reference data (prices, securities) and identity tables are exempt. Method: the `capi-migration` skill.
- **Request scope** (#557): every `JwtGuard` request runs in one transaction as its user (`OwnerScopeInterceptor`), so a caught query failure aborts the request: run a query that may fail in its own `db.transaction(...)`. Opt-outs: `@WithoutOwnerScope()`, `outsideOwnerScope`, `DatabaseService.outsideRequest`, `asOwner` for jobs.
- **Two locks** (#558): every row id in a path is checked against the user before the handler (404; `database/request-scope/owned-params.ts`), and row-level security keeps every query to the user's rows (the API connects as `capi_app`); services need no `user_id` filter. `app.isolation.spec.ts` covers every route.
- **Private rows are never read by another user**: what users share lives in shared tables, written by each member from their own data.

Details: [`docs/domain/several-users.md`](docs/domain/several-users.md).

### Modules (ADR 0013, #980)

A user switches modules on and off; **a switch hides, it never recomputes**: no service that computes a figure reads `user_modules` (lint), a module's rows keep counting, its routes answer 404 (`@RequiresModule`). One registry, `@capi/shared/modules`; a new module also replaces `module_registry()` in its migration. Details: [`docs/domain/modules.md`](docs/domain/modules.md).

### Money and dates

- Money is stored as **integer cents** (`bigint` / `integer` columns), never as floats. Currency is **EUR**.
- Parse amounts from strings directly into cents (e.g. `"1 234,56"` → `123456`); never go through `parseFloat`. Convert to a decimal representation only at the display edge (e.g. `Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })`).
- Transaction dates are **calendar dates** (`date` columns / `YYYY-MM-DD` strings), not timestamps. Never shift them through a time zone conversion.
- The app time zone is **Europe/Paris**. Anything that depends on "today" or "this month" (month boundaries, forecasts) is computed in Europe/Paris.

### Transactions

- Every transaction has a `kind`: `expense`, `income` or `transfer`. **A categorized transaction or split part has its category's kind, always** (#368, [ADR 0005](docs/adr/0005-data-model-consolidation.md) R1); the `transactions_kind_follows_category` trigger keeps it so on every write path.
- Moves between the user's own accounts are `transfer` and must **never** count as income or expense in any statistic, budget or forecast. A transfer names its other account (`counterpart_account_id`, #296, [ADR 0004](docs/adr/0004-transfer-links-and-contributions.md)); a link removed by hand stays removed.
- **The transaction editor saves everything at once** (#435): one draft, one `POST /api/transactions/:id/edit` in **one database transaction**.

Details: [`docs/domain/transactions.md`](docs/domain/transactions.md).

### Money owed (Remboursements, #359)

A receivable's state is computed, never stored. **The counting rule lives in the `transaction_lines` view only** (ADR 0005 R8). Net worth is cash only; what is owed is shown beside it, never in it. **A share repaid (even partly) or let go is never removed implicitly** (#438). Details: [`docs/domain/money-owed.md`](docs/domain/money-owed.md#in-short).

A contact linked to a Capi user (#561) shares its items through the shared tables `contact_links` / `shared_claims` (members policy, each side writes only its own rows): [linked contacts](docs/domain/money-owed.md#linked-contacts-561).

### Recurring items (Abonnements)

A detection run refreshes the stats only, never the user's columns. A confirmed quarterly or yearly debit **is** a prepaid item (#439), never a cadence rule in `transaction_lines`; a confirmed monthly or weekly debit's charge, or credit's income (#967), is an **expected** row (#661, « Prévu ») until its bank row replaces it. Details: [`docs/domain/recurring.md`](docs/domain/recurring.md).

### Envelopes (#429)

Money set aside for a goal ([ADR 0008](docs/adr/0008-envelopes.md)), **never a transaction**: nothing that reads balances, net worth or statistics reads them, and a balance under its envelopes is reported, **never reduced automatically**. Details and which writes the MCP may do: [`docs/domain/envelopes.md`](docs/domain/envelopes.md#in-short).

### Notifications (#721)

Every notification goes through `NotificationsService.notify` (the user's choice, quiet hours, digest), and **its text never carries an amount, a balance, a bank label or an account number** (checked in code and by the database; only a friend's email shows its shared expenses' amounts). A push goes only to a known push service (`notifications/push-services.ts`, #764); a device is deleted only on a 404 / 410 from the push service or an endpoint outside that list, an installed app's phone only on Apple's 410 (#1501). Details: [`docs/domain/notifications.md`](docs/domain/notifications.md).

### Month comparisons

Statements are imported by hand, so the current month is often empty or partial. Every page that compares months goes through `apps/api/src/coverage/` (a month is `complete`, `partial` or `empty`): a partial month is compared **like for like**, an empty month not at all, and the forecast projects from the day after `knownUntil`, never from today. Details: [`docs/domain/months-and-dashboard.md`](docs/domain/months-and-dashboard.md).

### Budgets, month close

Budgets: one effective-dated `budgets` table for expense targets and planned income, read from `transaction_lines` ([`docs/domain/budgets.md`](docs/domain/budgets.md)). Closing a month freezes its report with `report_version`, read only through `upgradeReport`, never recomputed; its « Cohérence des chiffres » checks (#427) are read only, never block, log counts only ([`docs/domain/month-close.md`](docs/domain/month-close.md)).

### Accounts and investments

Types: `checking`, `savings`, `meal_voucher`, `gift_card` (#941: credited once, closed when spent or expired), `brokerage` (PEA), `securities` (compte-titres), `life_insurance`, `employee_savings`, `crypto`. Only **bank accounts** (`BANK_ACCOUNT_TYPES`: checking, savings) take a bank import and are projected by the forecast, except one followed by its **balance alone** (« Solde seul », `balance_only`, #775: typed balances, no import, `isImportedAccount`). A compte-titres' dividends are information only, never in a value or a statistic. Details: [`docs/domain/accounts.md`](docs/domain/accounts.md), [`docs/domain/investments.md`](docs/domain/investments.md).

### Crypto

Quantities and prices are **exact decimal strings** (`apps/api/src/common/decimal.ts`), never `parseFloat`; value = round half to even of quantity × price, in cents. Prices come from a key-less public API, **server-side only**, kept as last known price when it fails (stale, never a 500). Imported and observed movements never both count; only a SHA-256 of a transaction hash is stored, never the hash or an address. Details: [`docs/domain/crypto.md`](docs/domain/crypto.md).

### Imports

- **Idempotent**: re-importing a file, or an overlapping one, never creates duplicates. Identical transactions on the same day are **kept**: the dedupe hash includes an occurrence index among identical (date, amount, normalized label) rows (`apps/api/src/imports/dedupe/dedupe.ts`). Rows from different sources are only shown as probable duplicates, never dropped automatically.
- Every import goes through a **preview** (new / duplicate / conflicting rows, continuity check); nothing is written until the user confirms.
- **CIC CSV**: `;` separator, **Windows-1252** (decode explicitly), decimal comma, `dd/mm/yyyy`, columns `Date` / `Date de valeur` / `Débit` / `Crédit` / `Libellé` / `Solde`. `Solde` checks continuity; it is not part of the dedupe hash.
- Other files: an import profile, the CIC parser or the standard CSV format (#431, [ADR 0007](docs/adr/0007-import-profiles.md)); unknown columns and invalid lines are listed in the preview, never imported silently.

Details: [`docs/domain/imports.md`](docs/domain/imports.md), [`docs/domain/import-formats.md`](docs/domain/import-formats.md), bank connections: [`docs/domain/bank-connections.md`](docs/domain/bank-connections.md).

### Categorization

Ordered rules first (first matching rule wins); correcting a category can create a rule. Details: [`docs/domain/categorization.md`](docs/domain/categorization.md).

### Privacy

- **No real financial data** in the repo, tests, fixtures, issues, PRs or logs: anonymized or synthetic only. Real exports live in the git-ignored `data/` folder; never commit it or paste its contents.
- **Never log** transaction labels, amounts, balances, quantities or values. The request log keeps the path only, never the query string (#181), and failed database queries are logged without their bound values (`common/logging/safe-error.ts`, `config/logger.ts`): keep both when changing the logger.
- **Encrypted columns** (#569): wallet keys, contact label words, notes and the VAPID private key are encrypted by the API (`encryptedText()`, `DATA_ENCRYPTION_KEYS`); read them through Drizzle only, never compare them in SQL ([details](docs/domain/privacy.md)).
- **Per-user data key** (#745, ADR 0011 B1): never stored, logged or returned in clear; only wrapped (`user_key_wrappers`, `refresh_tokens.session_key`), opened by the password, a passkey's PRF output, the recovery key or the session's `data_key` cookie ([details](docs/domain/data-key.md)).
- **Security monitoring** (#570): count a security event with `recordSecuritySignal(kind)` (the kind only); the owner's alerts (ntfy) carry counts and the host name, never a user, an email, a label or an amount ([incident runbook](docs/runbooks/incident.md)).
- **No third-party analytics or tracking.** The price API receives only asset ids and the asset search text. Capi counts its **testers'** use only (#1523), by names from closed lists, never an amount or a text; refusing deletes it ([`docs/domain/usage.md`](docs/domain/usage.md)); what they send him on purpose is encrypted ([`docs/domain/feedback.md`](docs/domain/feedback.md)).
- **GDPR** (#571): register, processors, DPIA, breach procedure and rights in [`docs/gdpr/`](docs/gdpr/README.md); a change to what is stored, kept or sent out updates them and the public `/confidentialite` page in the same PR.
- **CSV exports** go through `apps/web/src/lib/csv.ts` (or its API copy `common/csv.ts`), which escapes formula cells (#175).

Details: [`docs/domain/privacy.md`](docs/domain/privacy.md), [`SECURITY.md`](SECURITY.md#in-short).

## Workflow conventions

Every convention in full: [`docs/runbooks/workflow.md`](docs/runbooks/workflow.md).

- **GitHub Flow**: never commit or push to `main`; changes only through a squash-merged PR with the four required checks green (rulesets: [`docs/security/threat-model.md`](docs/security/threat-model.md)). One branch per issue, `feat|fix|chore|docs/<issue>-<slug>`; conventional commits in English; PRs follow `.github/pull_request_template.md` with `Closes #<issue>`, and a PR that changes the app has its French « Aperçu » and « À tester » sections. Method: the `capi-pr` skill.
- **Three versions** (the owner's rule, 2026-12-27): every new feature and every changed element is looked at in the Expo app, the web on a phone and the web on a computer, kept aligned, with no feature lost in one of them; a version left for later gets its issue before the merge ([`docs/domain/three-versions.md`](docs/domain/three-versions.md)).
- **Auto-merge** (#600): a PR without the `visuel` or `à-valider` label is auto-merged by the session; a labelled one waits for the owner ([morning routine › Auto-merge](docs/runbooks/morning-routine.md#auto-merge)).
- **Routines** (#601): ready issues are started one thread each and decided alone, the owner asked only by decision card ([`docs/runbooks/morning-routine.md`](docs/runbooks/morning-routine.md), [`docs/runbooks/routines.md`](docs/runbooks/routines.md)).
- **Releases** are `vX.Y.Z` tags ([version rule](docs/runbooks/deploy.md#version-numbers)), created by the owner or by `/capi-release` after his « Oui » on a card; the deploy still waits for his `production` approval (#906); every push to `main` deploys staging (demo data, [`docs/runbooks/staging.md`](docs/runbooks/staging.md#in-short)); every PR that changes the app gets a preview at `capi-pr-<n>.gbodin.cloud` ([`docs/runbooks/previews.md`](docs/runbooks/previews.md#in-short)).
  - **The previews' engine and panel live in [apercus](https://github.com/GregoireBDN/apercus)** (2026-12-23), shared with the other projects: what is Capi's there is `projects/capi.conf` and `projects/capi.env`; the app knows previews only through `docker-compose.preview.yml`, `preview.yml` and the demo sign-in.
- **Security** ([`SECURITY.md`](SECURITY.md#in-short)): least-privilege workflows, actions pinned by SHA, pnpm's supply-chain settings never lowered, an accepted finding needs a `fix` issue.
- **Issues** use `.github/ISSUE_TEMPLATE/`, a type label, an `area:*` label and a [milestone](https://github.com/GregoireBDN/capi/milestones).
- **Clean code ratchet** (#970): `pnpm arch:check` (in `pnpm lint`) refuses a new cycle between domains or files, a new file over 600 lines or function over 80 (component 300), complexity 15, 3 parameters, and any growth of an exception in `arch-baseline.json`; a figure that went down is lowered with `pnpm arch:check --update` in the same PR. Method: the `capi-propre` skill.
- **Tests are required** for import, parsing, deduplication and categorization logic, with anonymized fixtures only.
- **Every business rule is also a database rule** (#367, ADR 0005 R3): a constraint in the same migration, never in the services alone, with a spec that breaks it and expects the refusal. Method: the `capi-migration` skill; conventions: [`docs/architecture/data-model.md`](docs/architecture/data-model.md#database-conventions).

## Monorepo structure

The architecture sections below in full: [`docs/architecture/codebase.md`](docs/architecture/codebase.md).

pnpm + Turborepo:

- `apps/api` — NestJS (Fastify), port 4000, routes under `/api`
- `apps/web` — React 19 + TanStack Start (SSR), port 3000; `src/admin/` is the [admin site](docs/domain/admin-site.md), a second build (#1682)
- `apps/ui-docs` — Storybook v9 for `@capi/ui`, port 6006
- `apps/mcp` — `@capi/mcp`, local MCP server (stdio)
- `apps/mobile` — `@capi/mobile`, the Expo phone app being built ([ADR 0015](docs/adr/0015-expo-app.md)); the API and the web app stay. Index, one file per screen: [`docs/domain/mobile-app.md`](docs/domain/mobile-app.md)
- `packages/shared` (`@capi/shared`, Zod schemas and the rules the web and phone apps share: [move one there, never copy it](docs/architecture/codebase.md#shared-rules-1329), #1329), `packages/ui` (`@capi/ui`, Radix + Tailwind components), `packages/config-typescript`

## Commands

```bash
pnpm dev | build | test | lint | check-types
pnpm generate        # OpenAPI spec + typed web client
pnpm --filter @capi/api dev    # or @capi/web, @capi/ui-docs (Storybook)
pnpm db:generate | db:migrate | db:seed | db:studio
pnpm db:demo [--reset | --if-empty]   # demo data, throwaway databases only
cd apps/api && pnpm vitest run src/auth/auth.service.spec.ts   # one test (same in apps/web)
```

- Pre-commit runs `lint-staged` (ESLint + Prettier).
- **Demo data** (#219): `usertest@finances.test` / `usertest` and `amitest@finances.test`, ~14 months of synthetic data; refuses `finances` and production; keep it in step with the schema ([local setup](docs/runbooks/local-setup.md#demo-data)).
- **Tests**: Vitest everywhere (API in Node, web in `jsdom` + Playwright E2E with `pnpm --filter @capi/web test:e2e`, Storybook with `@storybook/addon-vitest`). API specs use the `_test` database (`TEST_DATABASE_URL`, else the app database name + `_test`), created and migrated by `apps/api/vitest.test-database.ts`, each spec in a rolled-back transaction: Postgres must run (`docker compose up -d`). Manual checks use a throwaway database, never `finances` (the `capi-verif` skill).

## Typed API client

The web app talks to the API only through the **generated client** (`apps/web/src/api/`; the phone app has its own copy, `apps/mobile/src/api/`): never hand-write fetch calls or edit the output. After changing DTOs or controllers (annotated with `@nestjs/swagger`), run `pnpm generate`. Swagger is served outside production only (#180). Details: [`docs/architecture/typed-api-client.md`](docs/architecture/typed-api-client.md).

## API architecture (NestJS)

One module per domain (`*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.schema.ts`), imported by others only through its `index.ts` facade (`#/owed`; tables from `#/database/schema`; same per `components/` folder on the web, #971).

- **Database**: `DatabaseService.db` (Drizzle). Tables extend `coreColumns`; instants are `timestamptz`; a new table gets its `<table>_set_updated_at` trigger; export every schema from `database/schema/index.ts`. Seed data (`apps/api/src/database/seed.ts`) refers to categories by `slug`. Details: [`docs/architecture/data-model.md`](docs/architecture/data-model.md#database-conventions).
- **Auth**: password, passkeys and Google (then Face ID or the password opens the data key, ADR 0012), sign-up by invitation only. `@UseGuards(JwtGuard)` on every non-public route, `@CurrentUser()`, cookies only through `auth/session-cookies.ts`, `FreshAuthGuard` to hand over or destroy the account. The admin account is refused on the public edge (`X-Capi-Edge`, set by Caddy, #568). Access tokens are read-only and deny writes by default: a write route opens to them with `@TokenAccess('write')` (never on deletes, account or auth changes, or imports other than the bank CSV preview and commit), listed in `TOKEN_MUTATING_ROUTES` of `app.routes.spec.ts`. Details: [`docs/domain/auth-and-sessions.md`](docs/domain/auth-and-sessions.md).
- **Email**: always through `EmailService.sendMail` (React Email templates, SMTP, Mailpit in dev at `localhost:8025`); SMTP down never fails `/api/health`. Details: [`docs/domain/emails.md`](docs/domain/emails.md).
- **Request bodies**: global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`); JSON deeper than 32 levels is refused (#182).
- **Health**: `GET /api/health` (database, SMTP when configured), used by the healthchecks and the deploy.
- **Path alias**: `#/*` resolves to `./src/*` in the API and the web app.

## Web architecture (TanStack Start)

File-based routing in `apps/web/src/routes/` (`routeTree.gen.ts` is generated, never edit it; root layout `routes/__root.tsx`). Components come from `@capi/ui` (`cn()` from `@capi/ui/lib/utils`); app composites stay in `apps/web/src/components/`. The browser calls only relative `/api/...` URLs, forwarded by the same-origin proxy (`routes/api/$.ts`) to `API_URL`, so the session cookies stay on the web origin; never publish the API port (`TRUSTED_PROXIES`). Details: [`docs/domain/containerisation.md`](docs/domain/containerisation.md#same-origin-api-proxy).

**Authenticated layout**: every signed-in page lives under `routes/_app.tsx` (files in `routes/_app/`), guarded during SSR. The shell, page headers, page actions, sheets, month bar and every other web convention: [`docs/domain/web-conventions.md`](docs/domain/web-conventions.md).

**Styling**: Tailwind CSS v4 via `@tailwindcss/vite`. Global styles in `apps/web/src/globals.css`; shared design tokens come from `@capi/ui/globals.css`. **[`DESIGN.md`](DESIGN.md)** (#693, Google's format) is the design system for agents: its tokens are generated from that file (`node scripts/design-md.mjs --write`, checked by `pnpm lint`); read it before any UI work. Theme (light/dark/auto) is initialized via an inline script in `__root.tsx` before hydration to avoid a flash.

**Mobile**: the app is mainly used from the phone — design mobile-first. It is installable as a PWA (see below); `viewport-fit=cover` is set, and `body` is padded with `env(safe-area-inset-*)` in `globals.css`.

**Mobile layout conventions** (22px root; [`docs/domain/web-mobile-layout.md`](docs/domain/web-mobile-layout.md#mobile-layout-conventions), checked by `mobile-layout.yml`, #668): touch targets ≥ 44×44 px (`touch-hitbox`), no horizontal page scroll down to 320px, cards in a row keep their own height (`items-start`), labels centred to the pixel (#563, [rule](docs/domain/web-conventions.md#centring-to-the-pixel)).

**PWA**: the service worker caches only the static app shell, **never** `/api/*`, pages or anything private; pages and the API answer `no-store`; strict CSP (never `'unsafe-inline'` or `'unsafe-eval'` in `script-src`, inline scripts in `lib/inline-scripts.ts`). Local, staging and production differ only by `APP_ENVIRONMENT` at runtime. Details: [`docs/domain/pwa.md`](docs/domain/pwa.md).

## MCP server (`apps/mcp`)

Local MCP server (stdio, `CAPI_API_URL` + `CAPI_API_TOKEN`, setup in [`apps/mcp/README.md`](apps/mcp/README.md)). Tools call `/api/*` only, never the database; write tools need `confirm: true` after a preview and there are no delete tools; stdout is the MCP channel (no `console.log`) and stderr gets only a tool name and an HTTP status. The methods live in the Skill `skills/capi/` (#497), not in tool descriptions. Details: [`docs/domain/mcp.md`](docs/domain/mcp.md).

## Component library (`@capi/ui` + `apps/ui-docs`)

`packages/ui` is the single source of primitives (`@capi/ui`, `@capi/ui/components/*`, `./globals.css`, `./lib/utils`); change a primitive there, never in `apps/web`, with its story in `apps/ui-docs`. Prototype stories (#351) live in `apps/ui-docs/src/prototypes/` only until the owner chooses; the PR that builds the choice deletes them. Method: the `capi-design` skill.

## Containerisation and environment

`docker compose up -d` starts PostgreSQL (`localhost:5432`) and Mailpit for dev. Production (`docker-compose.prod.yml`, project `capi`): no `ports:`, hardened containers, migrations and seed on every deploy; a local run of the production images always uses its own project name (`-p capi-local`) and `DB_VOLUME`. Details: [`docs/domain/containerisation.md`](docs/domain/containerisation.md). Environment: copy `apps/api/.env.example` to `apps/api/.env`; `JWT_SECRET` (≥ 32 characters) is required in production; never real credentials or data in `.env.example` ([every variable](docs/runbooks/local-setup.md#environment)).
