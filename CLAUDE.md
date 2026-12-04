# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. Read the **Domain rules** and **Workflow conventions** sections before touching any import, transaction or stats code.

Each feature's details (routes, pages, edge cases, the owner's choices) live in [`docs/domain/`](docs/domain/README.md), one file per domain. Before changing a feature, read its file; when a change adds or alters a feature, update that file, not this one. This file keeps only what every session needs: the product, the non-negotiable domain rules, the workflow, the commands and the architecture in short. It stays under 40 KB (`scripts/check-claude-md.mjs`, run by `pnpm lint`, #626): add one line and a link, never the details.

## Product vision

**Capi** (named « Finances » until #464: the packages are `@capi/*` and the images `capi-*`; the compose projects, server folders, URLs and databases still say `finances`, renamed or kept as decided in [`docs/runbooks/rename.md`](docs/runbooks/rename.md)) is a single-user, self-hosted personal finance tracker. The owner imports bank CSV exports and statements; transactions are parsed, deduplicated, normalized and categorized automatically. Dashboards show:

- all accounts and net worth;
- monthly income, expenses and savings;
- budget vs target per category;
- subscriptions and fixed costs (auto-detected recurring transactions);
- savings and investments (PEA, life insurance, employee savings, crypto);
- an end-of-month forecast.

It is prototyped locally first, then deployed on a VPS and used from the phone as a PWA, ideally reachable only through Tailscale. Today there is exactly one user: no public sign-up, no third-party analytics. A few invited users, each seeing only their own data and what they choose to share, are being built (#538, [ADR 0009](docs/adr/0009-several-users.md)); sign-up stays invitation only.

## Domain rules

These rules are non-negotiable. Code, tests and reviews must enforce them.

### Several users (ADR 0009, #538, in progress)

- **Every private row names its owner** (#555): a new domain table gets `user_id` (`ownerColumn()`, default `app_user_id()`, `ON DELETE CASCADE`), `UNIQUE (id, user_id)` if other tables point at it, composite foreign keys `(x_id, user_id)` to its parents (SQL, by hand in the migration), unique keys that start with `user_id`, and `ENABLE` + `FORCE ROW LEVEL SECURITY` with its `<table>_owner` policy; `database/schema/owner.spec.ts` fails otherwise. Only global reference data (prices, securities) and identity tables are exempt (ADR).
- **Request scope** (#557): every `JwtGuard` request runs in one transaction as its user (`OwnerScopeInterceptor`), so a caught query failure aborts the request: run a query that may fail in its own `db.transaction(...)`. Identity routes opt out (`@WithoutOwnerScope()`), global writes (prices) run in `outsideOwnerScope`, work that outlives the request in `DatabaseService.outsideRequest`, jobs in `asOwner`.
- **Two locks** (#558): every row id in a path is checked against the user before the handler (404; a new route's id goes in `database/request-scope/owned-params.ts`), and row-level security keeps every query to the user's rows (the API connects as `capi_app`); services need no `user_id` filter. Database specs use `asSpecOwner(tx)` (`asTableOwner` to break a rule on purpose); `app.isolation.spec.ts` covers every route.
- **Private rows are never read by another user**: what users share lives in shared tables, written by each member from their own data.

Details: [`docs/domain/several-users.md`](docs/domain/several-users.md).

### Money and dates

- Money is stored as **integer cents** (`bigint` / `integer` columns), never as floats. Currency is **EUR**.
- Parse amounts from strings directly into cents (e.g. `"1 234,56"` → `123456`); never go through `parseFloat`. Convert to a decimal representation only at the display edge (e.g. `Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })`).
- Transaction dates are **calendar dates** (`date` columns / `YYYY-MM-DD` strings), not timestamps. Never shift them through a time zone conversion.
- The app time zone is **Europe/Paris**. Anything that depends on "today" or "this month" (month boundaries, forecasts) is computed in Europe/Paris.

### Transactions

- Every transaction has a `kind`: `expense`, `income` or `transfer`.
- **A categorized transaction or split part has its category's kind, always** (#368, [ADR 0005](docs/adr/0005-data-model-consolidation.md) R1): an incoming amount in an expense category is a refund of it, an outgoing one in an income category lowers that income. `transactions.kind` is chosen freely only on an uncategorized row; the `transactions_kind_follows_category` trigger keeps it equal to the category's on every write path.
- Moves between the user's own accounts (e.g. checking → Livret A, checking → PEA) are `transfer` and must **never** count as income or expense in any statistic, budget or forecast.
- **Transfer links** (#296, [ADR 0004](docs/adr/0004-transfer-links-and-contributions.md)): `transactions.counterpart_account_id` names the other account of a transfer, only on transfers; a link removed by hand stays removed.

- **The transaction editor saves everything at once** (#435): its steps and option screens (split, shares, repayments, prepaid…) edit one draft, nothing is saved while editing, ✕ with changes asks first; « Enregistrer » sends one `POST /api/transactions/:id/edit` that applies every change through the services of their own routes in **one database transaction** (all or nothing). Manual entry, bulk edits and the MCP keep their routes.

Details (kind rules, transfer links, manual transactions, hand edits, splits, the transaction editor): [`docs/domain/transactions.md`](docs/domain/transactions.md).

### Money owed (Dépenses partagées, #359)

Contacts, receivables (`owed_to_me` / `i_owe`) and their repayments; a receivable's state is computed, never stored. The two lists are offset against each other only by an **offset** (« Compenser », #484), and what was let go is an amount (`forgiven_cents`, #437): the database keeps repaid + let go ≤ the share. **The counting rule lives in the `transaction_lines` view only** (ADR 0005 R8): an expense counts minus its shares owed to the owner, and the part of a transfer linked as a repayment is neither income nor spending. Net worth is cash only; what is owed is shown beside it, never in it. **A share repaid (even partly) or let go is never removed implicitly** (#438): deleting it is refused (409) and the database refuses deleting a receivable that still has repayments; only undoing an import and deleting an account delete them on purpose (`deletePaymentsOfShares`). Details: [`docs/domain/money-owed.md`](docs/domain/money-owed.md#in-short).

### Recurring items (Abonnements)

Series found by the detector (`suggested`, `confirmed`, `dismissed`); a detection run refreshes the stats only, never the user's columns. Prepaid subscriptions (paid once for a term, on confirmed debits only) and cancellation (« Résilier », an end date `ended_on`, not a status). A confirmed quarterly or yearly debit **is** a prepaid item of term 3 / 12 (#439): its charges are its payments, out of averages, its renewal reminded; never a cadence rule in `transaction_lines`. A confirmed monthly or weekly debit's charge is created on its day as a manual **expected charge** (#661, « Prévu »), an occurrence of its series, replaced by its bank row at import by merchant key. Details: [`docs/domain/recurring.md`](docs/domain/recurring.md).

### Envelopes (#429)

Money set aside for a goal, split across accounts ([ADR 0008](docs/adr/0008-envelopes.md)). **Never a transaction**: an envelope's amount on an account is the sum of its `envelope_movements` (ledger: `start`, `move`, `split`, `transfer`, `spend`), « libre » = balance − envelopes, and nothing that reads balances, net worth or statistics reads them. A balance under its envelopes is reported (`shortfallCents`), **never reduced automatically**; savings are split by an account's key only as offers the owner confirms. An attached expense keeps its category and counts once; what the envelope paid **adds to that month's budget** of its categories (`envelopes/paid.ts`). Every write is session only, except creating one, adding to one from « libre » (#518) and attaching an expense or a transfer out to one (#537): the MCP's `create_envelope` / `add_to_envelope`, `write` token; the MCP reads them. Details: [`docs/domain/envelopes.md`](docs/domain/envelopes.md#in-short).

### Month comparisons

- Statements are imported by hand, so the current month is often empty or partial. Every page that compares months (spending, savings, budget, the dashboard's current month) goes through `apps/api/src/coverage/`: `dataUntil` is the latest booked transaction or committed import end (per account, overall = the latest of them), never after today in Europe/Paris; a month is `complete`, `partial` (first `throughDay` days known) or `empty`.
- A partial month is compared **like for like** (the same first days of the other months); an empty month is not compared at all. The forecast projects from the day after `knownUntil`, never from today. The dashboard follows today, not a month.

Details (month navigation and the month bar, Opérations filters, Mouvements' Revenus · Dépenses · Épargne, the forecast, the dashboard): [`docs/domain/months-and-dashboard.md`](docs/domain/months-and-dashboard.md).

### Budgets

Expense targets and planned income in one `budgets` table (effective-dated, carried over), tracked lines (the dashboard's « Budgets suivis »), the owner's part read from `transaction_lines`, what envelopes paid added to the target. Details: [`docs/domain/budgets.md`](docs/domain/budgets.md).

### Month-end review (closing a month)

The guided « Bilan du mois » computes its steps from existing data; closing freezes the report with its shape's version (`report_version`), read only through `upgradeReport`, never recomputed. Its « Cohérence des chiffres » step (#427, `apps/api/src/integrity/`, `GET /api/integrity?month=`, MCP `integrity_checks`) checks the stored data against itself (bank balances vs running balances and statements, crypto holdings vs the last complete read, money owed never below zero, income − expenses = saved with moves between own accounts excluded); read only, never blocks the app or the close, logs counts only. Details: [`docs/domain/month-close.md`](docs/domain/month-close.md).

### Accounts

- Account types: `checking`, `savings`, `meal_voucher` (« Titres-restaurant »), `brokerage` (PEA), `securities` (« Compte-titres », #414), `life_insurance`, `employee_savings`, `crypto`.
- **Lines by ISIN** (`POSITION_ACCOUNT_TYPES`): a PEA and a compte-titres hold them alike (statements, prices, computed values); only a PEA has a ceiling and a 5-year date, only a compte-titres records dividends (typed, information only: never in a value, an invested amount or a statistic).
- **Transactional accounts** (checking, savings, meal voucher) have their balance from transactions. **Bank accounts** (checking, savings: `BANK_ACCOUNT_TYPES`, `isBankAccount`) are fed by imports; only they take a bank import, are checked for imports up to date (the month review's accounts to update, the month close's import step) and are projected by the forecast.

Details (meal vouchers, archive or delete, a cash account's page, account lists): [`docs/domain/accounts.md`](docs/domain/accounts.md). Investment accounts (dated value snapshots, the lines of a PEA or a compte-titres, a compte-titres' dividends, one invested amount per account, the investment summary, Épargne): [`docs/domain/investments.md`](docs/domain/investments.md).

### Crypto

- Crypto accounts hold **holdings** (`crypto_holdings`: asset, location label such as a wallet or exchange, quantity, optional invested cents). Quantities (`numeric(38, 18)`) and EUR prices (`numeric(38, 12)`) are **exact decimal strings** handled with the BigInt helper in `apps/api/src/common/decimal.ts` (shared with a PEA's lines, #413); never `parseFloat` them. Value = round half to even of quantity × price, in cents.
- Prices come from a key-less public API, **server-side only**, cached and kept as last known price when the API fails (flagged stale, never a 500). The crypto reads answer from the database only; the live step is a separate request.

- **Ledger Live imports** (#426): a wallet takes its Ledger Live operations history like an exchange its export (preview, dedupe hash with occurrence index, nothing written before the commit, session only); its holdings stay the chain's, its observed movements are rewritten around the imported ones so **observed and imported movements never both count**; transfers are matched **by transaction hash** first, then by the rules. Only a SHA-256 of the transaction hash is stored (`tx_hash_digest`), never the hash, an address or the xpub column.

Details (prices, cost basis, observed movements, wallet sync, exchange and Ledger Live imports, daily values, the crypto pages): [`docs/domain/crypto.md`](docs/domain/crypto.md).

### CIC CSV import format

The first supported bank is CIC. Its CSV export:

- uses `;` as separator;
- is encoded in **Windows-1252** (decode explicitly, do not assume UTF-8);
- uses a comma as decimal separator;
- uses `dd/mm/yyyy` dates;
- has the columns `Date` / `Date de valeur` / `Débit` / `Crédit` / `Libellé` / `Solde`, where `Solde` is the running balance after the row.

The running balance is used to **check continuity** (previous balance + amount = new balance, within a file and across imports) and to rank probable duplicates between sources; it is not part of the dedupe hash.

### Imports

- Imports are **idempotent**: re-importing a file, or a file whose period overlaps a previous import, must not create duplicates.
- Legitimate identical transactions on the same day (same date, amount and label, e.g. two identical card payments) must be **kept**. The dedupe hash includes an occurrence index among identical (date, amount, normalized label) rows in file order, so they stay distinct and a re-imported file still matches. Rows from different sources (e.g. the spreadsheet history vs a CSV export) are compared by a fuzzy probable-duplicate check and shown as conflicts in the preview, never dropped automatically. See `apps/api/src/imports/dedupe/dedupe.ts`.
- Every import goes through a **preview** (new / duplicate / conflicting rows, continuity check) before it is committed. Nothing is written until the user confirms.
- **Formats** (#431, [ADR 0007](docs/adr/0007-import-profiles.md)): a bank file is read by a saved **import profile** (`import_profiles`: column mapping, date layout, decimal mark, encoding, separator, recognised from the exact header), the CIC parser, or the app's **standard CSV format** (`date;amount;label;balance`, documented in [`docs/domain/import-formats.md`](docs/domain/import-formats.md), with an investment-movements variant for #432), in that order; anything else is `400 Unrecognised CSV format`, mapped once on the Relevés page, or converted to the standard format by Claude through the MCP. Unknown columns (`ignoredColumns`) and invalid or unrecognised lines (`issues`) are listed in the preview, never imported silently; every reader yields the same `ParsedRow`, so dedupe and continuity are unchanged.

Details (undoing an import, reconciliation with manual transactions, the one-shot spreadsheet history import): [`docs/domain/imports.md`](docs/domain/imports.md); formats and profiles: [`docs/domain/import-formats.md`](docs/domain/import-formats.md).

### Categorization

- Categories are assigned by **ordered rules** first (first matching rule wins).
- Correcting a category can create a new rule, so similar transactions are categorized automatically next time.

Details (computed rule order, the review queue, categories and seed data): [`docs/domain/categorization.md`](docs/domain/categorization.md).

### Privacy

- **No real financial data** in the repo, tests, fixtures, issues, PRs or logs. Use only anonymized or synthetic fixtures (fake labels, amounts and account numbers).
- Real bank exports live in the git-ignored `data/` folder at the repo root. Never commit it and never paste its contents anywhere.
- Do not log transaction labels, amounts or balances. Query strings carry the transactions search text (`?q=`) and filters: the API request log keeps the path only (`req.url` without its query, no `query`, `Referer` without its query; `req` serializer in `config/logger.ts`, `common/logging/safe-url.ts`, #181), and so does the `path` of `AllExceptionsFilter` log lines (its error body keeps the URL). Failed database queries carry their bound values (Drizzle's `Failed query: ... params: ...` message, `params`, the Postgres `detail`): the logger's `err` serializer and `logMethod` hook (`apps/api/src/common/logging/safe-error.ts`, wired in `config/logger.ts`) reduce them to the error class, SQL text, Postgres code and object names, and stack frames. Keep them when changing the logger.
- **No third-party analytics or tracking**, on the API or on the web app.
- **Privacy**: the price API only receives asset ids (and the asset search text), never quantities or values. Never log quantities, prices × quantities or values.
- **CSV exports** (the month report, « Mes données » #548 through its identical API copy `common/csv.ts`, any future one) are written with `apps/web/src/lib/csv.ts`: `text()` cells starting with `=`, `+`, `-`, `@`, a tab or a carriage return are prefixed with `'` and quoted (CSV / formula injection, #175), `amount()` cells are integer cents written with a decimal comma and keep their minus sign.

## Workflow conventions

- **GitHub Flow**: `main` is always deployable. Never commit or push directly to `main`. The repository is public; the `main` ruleset enforces it: changes only through a squash-merged PR, with the four required checks green (`lint · types · test · build`, `dependency audit`, `SAST (Semgrep)`, `secrets (gitleaks)`), no force-push or deletion, no bypass. A second ruleset lets only admins create, move or delete `v*` tags. Secret scanning and push protection are on.
- One short-lived branch per issue, named `feat/<issue>-<slug>`, `fix/<issue>-<slug>`, `chore/<issue>-<slug>` or `docs/<issue>-<slug>` (e.g. `feat/12-cic-csv-parser`).
- **Skills** (#691): the methods live in `.claude/skills/` (`capi-design` before any screen, `capi-pr` for commits and PRs, `capi-migration` for any schema change, `capi-verif` before calling a change done); the rules stay here and in `docs/`. Every skill and budget at a glance: [`docs/ai/README.md`](docs/ai/README.md), generated by `pnpm ai:inventory` (#694).
- **Conventional commits in English**, scoped by app or package when relevant: `feat(api): ...`, `fix(web): ...`, `docs: ...`, `chore(ci): ...`.
- PR descriptions follow `.github/pull_request_template.md` and contain `Closes #<issue>`.
- CI (lint, types, tests, build) must be green before merging. Merge with **squash merge**.
- **Auto-merge** (#600, [details](docs/runbooks/morning-routine.md#auto-merge)): `pr-labels.yml` labels a PR `visuel` (web, UI) or `à-valider` (migrations, auth, workflows, deploy, compose). A session that opens a PR with neither label enables auto-merge (squash) with its own GitHub access, never `GITHUB_TOKEN`; a labelled PR waits for the owner. **Every PR that changes the app says how to test it** in its « À tester » section (2 to 5 numbered steps `Écran › action → ce qu'il doit voir`, optional leading `` `/path` ``): the previews panel shows them on « 🧪 Tester » (#644). It also names itself in French in its « Aperçu » section (a short title line, then one sentence), shown on its preview card instead of the English title.
- **Morning routine** (#601, [`docs/runbooks/morning-routine.md`](docs/runbooks/morning-routine.md)) and the other routines ([`docs/runbooks/routines.md`](docs/runbooks/routines.md)): every ready issue (no open GitHub « blocked by » issue, not an epic, `à-toi`, `proposition` or `pas-maintenant`; computed, never set by hand) is started one thread each, up to 6 at once (3 visual), one migration at a time, at 6:00, 12:00, 18:00 and whenever an issue closes; a thread decides alone how to build its ticket and asks the owner by decision card only for a visual direction, a `visuel` or `à-valider` PR, a change of scope or anything irreversible. Follow-up work becomes a new issue (with its « blocked by » link if it waits for one).
- **Security checks** ([`SECURITY.md`](SECURITY.md#in-short)): `security.yml` (audit, Semgrep, gitleaks) and `container-scan.yml` (Trivy); least-privilege `permissions:`, actions pinned by SHA; pnpm's supply-chain settings are never lowered (an exception is an exact `name@version` with a reason); an accepted finding needs a `fix` issue and an allow-list entry. Re-run the manual audit (`docs/security/`) when auth, the proxy or the deployment changes.
- **Releases** ([`docs/runbooks/deploy.md`](docs/runbooks/deploy.md#in-short)) are git tags `vX.Y.Z` on `main`, the owner's: `release.yml` scans and pushes the images, then deploys once the owner approves `production` (automatic rollback; re-run with an existing tag to roll back).
- **Staging** (#421, [`docs/runbooks/staging.md`](docs/runbooks/staging.md#in-short)): every push to `main` deploys `capi-staging` (demo data only, yellow on screen) with no manual step; a failed staging deploy never touches production.
- **Pull request previews** (#599, [`docs/runbooks/previews.md`](docs/runbooks/previews.md#in-short)): every push to a PR that changes the app is served at `capi-pr-<n>.gbodin.cloud` (tailnet, demo data only, signed in to the demo account): test a PR there, from the phone.
  - **Keep the preview launcher movable to the infra repo** (owner's rule, 2026-11-28): it will become a generic kit for every project (GregoireBDN/infra #21) once a second project needs previews. The generic engine (`deploy/preview.sh`, `deploy/preview-panel/`, `deploy/systemd/capi-previews*`) never hard-codes Capi: what is Capi's own (repository, image names, migrate / seed / demo commands, health URL, forbidden aliases, the settings allow-list) stays in named variables or one clearly marked block, ready to become a per-project `preview.conf`; the engine reads nothing from `apps/`; the app knows previews only through `docker-compose.preview.yml` and the demo sign-in. A change that ties the two closer is refused or reworked.
- Issues use the templates in `.github/ISSUE_TEMPLATE/` (feature, bug, chore — each with Context / Scope / Acceptance criteria / Out of scope), get a type label (`feat`, `fix`, `chore`, `docs`) plus an `area:*` label, and belong to a milestone:
  - **M1** Foundations
  - **M2** Import
  - **M3** Transactions & Dashboard
  - **M4** Subscriptions & Savings
  - **M5** Mobile (PWA)
  - **M6** Deployment
  - **M7** Access & security
  - **M8** Claude (MCP)
  - **M9** Month-end review
  - **M10** Everyday use
  - **M11** UX overhaul & insights
- **Tests are required** for import, parsing, deduplication and categorization logic, using anonymized fixtures only.
- **Every business rule is also a database rule** (#367, ADR 0005 R3). A feature that adds a column or a table writes its invariants as constraints in the same migration (a check, a foreign key with the right `ON DELETE`, a unique index, or a trigger when a check can't say it), never in the services alone: a forgotten write path must fail loudly, not skew a statistic. Before adding a rule to existing data, the migration fixes the rows that break it when the fix is certain and otherwise stops with a count (`RAISE EXCEPTION` with the number of rows, never the rows themselves). Each constraint gets a spec that inserts or updates a row breaking it and expects the refusal (`database/schema/constraints.spec.ts` or the feature's own spec). Every write path that changes a value a rule depends on (a kind, a status, a source) clears what the new value forbids, in the same statement. New tables also get `coreColumns` (`timestamptz`) and their `set_updated_at` trigger (see API architecture › Database).

## Monorepo structure

pnpm + Turborepo monorepo with four apps and three shared packages:

- `apps/api` — NestJS backend (Fastify adapter), port 4000, all routes prefixed with `/api`
- `apps/web` — React 19 + TanStack Start (SSR), port 3000
- `apps/ui-docs` — Storybook v9 for the `@capi/ui` component library, port 6006
- `apps/mcp` — `@capi/mcp`, local MCP server (stdio) for Claude Desktop / Claude Code, see MCP server below
- `packages/shared` — `@capi/shared`, shared Zod schemas used by both apps
- `packages/ui` — `@capi/ui`, the Radix + Tailwind component library consumed by `apps/web` and documented by `apps/ui-docs`
- `packages/config-typescript` — shared TypeScript configs (`base.json`, `nestjs.json`, `react.json`)

## Commands

```bash
# From repo root — runs all apps via Turborepo
pnpm dev
pnpm build
pnpm test
pnpm lint
pnpm check-types
pnpm generate        # regenerate OpenAPI spec + typed web client (see "Typed API client")

# Scoped to a single app
pnpm --filter @capi/api dev
pnpm --filter @capi/web dev
pnpm --filter @capi/ui-docs dev   # Storybook

# Database (root shortcuts for the @capi/api scripts)
pnpm db:generate   # generate Drizzle migrations
pnpm db:migrate    # apply migrations
pnpm db:seed       # seed reference data (default categories); idempotent, safe to re-run
pnpm db:demo       # demo account + synthetic data, throwaway databases only (see Demo data)
pnpm db:studio     # Drizzle Studio

# Run a single web test
cd apps/web && pnpm vitest run src/path/to/test.ts

# Run a single API test
cd apps/api && pnpm vitest run src/auth/auth.service.spec.ts
```

Pre-commit hook runs `lint-staged`: ESLint + Prettier on `.ts`/`.tsx`, Prettier on JSON/MD/YAML.

**Demo data** (#219, [`docs/runbooks/local-setup.md`](docs/runbooks/local-setup.md#demo-data)): `pnpm db:demo [--reset | --if-empty]` seeds a verified owner `usertest@finances.test` / `usertest`, a second user `amitest@finances.test` (same password) and ~14 months of synthetic data, on throwaway databases only (it refuses `finances` and production). Use it for manual and UX checks; keep it in step with the schema when a migration adds data the pages rely on.

**Testing note**: both apps use **Vitest**. The API's `vitest.config.ts` runs in a Node environment and picks up `src/**/*.spec.ts`; use `pnpm --filter @capi/api test` (or the single-file form above). The web app uses Vitest + Testing Library (`jsdom`), plus Playwright for E2E (`pnpm --filter @capi/web test:e2e`).

**Test database**: API specs never touch the app database. `apps/api/vitest.config.ts` gives the workers `DATABASE_URL` = `TEST_DATABASE_URL`, or the app database name + `_test` (`finances` → `finances_test`), and refuses to run if both point at the same database. Its global setup (`apps/api/vitest.test-database.ts`) creates that database if missing and applies the migrations, so Postgres must be running (`docker compose up -d`). Database specs run inside transactions that are rolled back; never connect them to another URL. When running servers by hand for manual checks, use a throwaway database too (e.g. `createdb finances_scratch`), never `finances`.

## Typed API client (codegen pipeline)

The web app talks to the API through a **generated, type-safe client** — do not hand-write fetch calls or edit the generated output. `pnpm generate` writes `apps/api/openapi.json` from the Nest app, then the client in `apps/web/src/api/` (`@hey-api/openapi-ts`); `build` and `check-types` depend on it. Regenerate after changing API DTOs/controllers and annotate endpoints with `@nestjs/swagger` decorators. Swagger UI and the document are served **outside production only** (#180). Details: [`docs/architecture/typed-api-client.md`](docs/architecture/typed-api-client.md).

## API architecture (NestJS)

Standard NestJS module structure: each domain has a `*.module.ts`, `*.controller.ts`, `*.service.ts` and `*.schema.ts` (Drizzle tables). Base modules: `Auth`, `User`, `Email`, `Database`, `Health`. Finance domains (accounts, imports, transactions, categories, budgets, snapshots, ...) follow the same layout, one module per domain.

**Database**: `DatabaseService` exposes `db` (a Drizzle `PostgresJsDatabase`). All tables extend `coreColumns` (`database/schema/core.schema.ts`: `id` UUID, `createdAt`, `updatedAt`). **Instants are `timestamptz`**, never `timestamp` without time zone; a migration creating a table adds its `<table>_set_updated_at` trigger. **The database enforces what the services guarantee** (#367, ADR 0005 R3), one spec per constraint in `constraints.spec.ts`. Export every schema from `database/schema/index.ts` and import from there. Details (the triggers, every check constraint, `bankRows`), ER diagrams and invariants: [`docs/architecture/data-model.md`](docs/architecture/data-model.md#database-conventions); the consolidation of #362 is [ADR 0005](docs/adr/0005-data-model-consolidation.md).

**Seed data**: `pnpm db:seed` runs `apps/api/src/database/seed.ts` (each user's default categories, idempotent; sign-up seeds the new user's, ADR 0009); categories are referenced by `slug`, never by display name. Details: [`docs/domain/categorization.md`](docs/domain/categorization.md#categories-and-seed-data).

**Auth (single user)**: password auth plus passkeys, no OAuth sign-in, no public sign-up once the owner exists. Use `@UseGuards(JwtGuard)` on every non-public route and read the user with `@CurrentUser()`. Read and set the session cookies only through the helpers of `auth/session-cookies.ts`. Routes that hand over or destroy the account need a fresh session (`FreshAuthGuard`). Personal access tokens and remote MCP OAuth tokens are read-only and deny-by-default for writes: a non-GET route is refused to tokens unless it declares `@TokenAccess('write')` (or `'read'` for a POST that saves nothing); `@TokenAccess('none')` locks a route to the session; never put `@TokenAccess('write')` on deletes, account or auth changes, or imports other than the bank CSV preview and commit; the routes open to tokens are the `TOKEN_MUTATING_ROUTES` allow-list of `app.routes.spec.ts`. Details (sessions, cookies, refresh rotation, passkeys, access tokens, remote MCP OAuth, SSR session renewal): [`docs/domain/auth-and-sessions.md`](docs/domain/auth-and-sessions.md).

**Email**: `EmailModule` renders React Email templates (`apps/api/src/email/templates/*.tsx`) with `@react-email/render` (not the `react-email` CLI) and sends them with `nodemailer` over SMTP, always through `EmailService.sendMail` (#677: HTML + plain text, logo attached inline never loaded from a URL, retries, logs with the kind and error class only; SMTP down never fails `/api/health`). In dev, SMTP points at **Mailpit** (`localhost:1025`, web UI at `localhost:8025`) started by `docker compose`. Details: [`docs/domain/emails.md`](docs/domain/emails.md).

**Request bodies**: the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) validates every DTO; JSON bodies nested deeper than 32 levels are refused with 400 before it runs (`common/http/json-depth.ts`, a Fastify `preValidation` hook, #182), since the pipe walks bodies recursively.

**Health**: `HealthModule` exposes `GET /api/health` (Terminus), checking the database and, when SMTP is configured, SMTP. The production healthchecks and the deploy script rely on it.

**Path alias**: `#/*` resolves to `./src/*` in both the API and web apps.

## Web architecture (TanStack Start)

File-based routing via TanStack Router — routes live in `apps/web/src/routes/`. `routeTree.gen.ts` is auto-generated; never edit it manually. The root layout is `routes/__root.tsx`.

**UI components**: live in the shared `@capi/ui` package (`packages/ui/src/components/`), Radix UI primitives styled with Tailwind CSS v4. Import them from `@capi/ui`. Use the `cn()` helper (`@capi/ui/lib/utils`, clsx + tailwind-merge) for class merging. App-specific composite components stay under `apps/web/src/components/`.

**Auth state**: client auth context in `apps/web/src/lib/auth-context.tsx`; theme via `apps/web/src/lib/use-theme.ts`.

**API access (same-origin proxy)**: `routes/api/$.ts` (`lib/api-proxy.ts`) forwards every `/api/*` request to `API_URL`; the browser client uses relative `/api/...` URLs, server-side code calls `API_URL` (`lib/server-api.ts`). Never point the browser at the API origin: the session cookies must stay on the web origin. Body limits, headers: [`docs/domain/containerisation.md`](docs/domain/containerisation.md#same-origin-api-proxy).

**Client IP**: per-IP rate limits use the real client IP, believed from `X-Forwarded-For` only from `TRUSTED_PROXIES`; never publish the API port. Details: [`docs/domain/containerisation.md`](docs/domain/containerisation.md#client-ip-trusted-proxies).

**Authenticated layout**: every signed-in page lives under `routes/_app.tsx` (files in `routes/_app/`), guarded during SSR. The shell, page headers, page actions, sheets, month bar and every other web convention: [`docs/domain/web-conventions.md`](docs/domain/web-conventions.md).

**Styling**: Tailwind CSS v4 via `@tailwindcss/vite`. Global styles in `apps/web/src/globals.css`; shared design tokens come from `@capi/ui/globals.css`. Theme (light/dark/auto) is initialized via an inline script in `__root.tsx` before hydration to avoid a flash.

**Mobile**: the app is mainly used from the phone — design mobile-first. It is installable as a PWA (see below); `viewport-fit=cover` is set, and `body` is padded with `env(safe-area-inset-*)` in `globals.css`.

**Mobile layout conventions** (the 22px root: `rem` is ~1.4× the usual, breakpoints stay in 16px units; details in [`docs/domain/web-mobile-layout.md`](docs/domain/web-mobile-layout.md#mobile-layout-conventions); checked on every web or UI pull request by `mobile-layout.yml`, #668, only new failures fail):

- **Touch targets ≥ 44×44 px** (`touch-hitbox`), adjacent hit areas never overlapping.
- **No horizontal page scroll down to 320px**: amounts never break inside, labels beside a value keep their words, tabular data scrolls inside its card.
- **Cards in a row keep their own height** (`items-start`); only KPI tiles share a row height.
- **Centred to the pixel** (#563): a label in a control is centred on its capitals (`cap-trim`), a count or icon on its ink, within 0.5px, checked by Storybook's « Foundations / Alignement » ([rule](docs/domain/web-conventions.md#centring-to-the-pixel)).

### PWA

Installable PWA with a small hand-written service worker that caches only the static app shell: **never** `/api/*`, pages or anything private (do not add runtime caching of pages or API responses). Pages and the API answer `no-store`; every page carries a strict CSP (never `'unsafe-inline'` or `'unsafe-eval'` in `script-src`; a new inline script goes in `lib/inline-scripts.ts`). Local, staging and production are told apart at runtime only (#454, #581), by the web service's `APP_ENVIRONMENT` (`local`, `staging`, `production`; unset: `local` outside a production build, else production): staging has a yellow header (`env-banner`) with « Staging », its own manifest, yellow icons and `theme-color`; a local server a hatched violet one (`env-banner-local`) with a laptop; production needs no variable and shows only the name. Details: [`docs/domain/pwa.md`](docs/domain/pwa.md).

## MCP server (`apps/mcp`)

Local MCP server for Claude Desktop / Claude Code (official TypeScript SDK, stdio transport, setup in [`apps/mcp/README.md`](apps/mcp/README.md)). Configured with `CAPI_API_URL` and `CAPI_API_TOKEN` (a personal access token: `read` for the read tools, `write` for the write tools); the names before #464, `FINANCES_API_URL` / `FINANCES_API_TOKEN`, are still read when the new ones are unset. Rules:

- **API only**: tools call `/api/*` with `Authorization: Bearer`, never the database or `apps/web` code. Read tools (`GET`, plus the read-only `POST /budgets/suggest`) keep working with a `read` token; write tools get a clear "lecture seule" error with one.
- **Write tools** never change anything without `confirm: true` (a preview first) and there are no delete tools.
- **Privacy**: stdout is the MCP channel (ESLint forbids `console.log`); stderr gets only a tool name and an HTTP status, never arguments, outputs, amounts, labels or the token.
- **Skill** `skills/capi/` (#497): the methods (bilan du mois, statement import, investments…) live there, not in tool descriptions; `src/skill.test.ts` checks the tools it names and keeps the definitions under a size budget.

Details (every tool, imports, month close, money owed, investments, output format, remote transport, tests): [`docs/domain/mcp.md`](docs/domain/mcp.md).

## Component library (`@capi/ui` + `apps/ui-docs`)

`packages/ui` is the single source of truth for primitives. It exports components individually (`@capi/ui/components/*`), the barrel (`@capi/ui`), `./globals.css` and `./lib/utils`. `apps/ui-docs` is a Storybook v9 (react-vite) instance documenting these components, with `@storybook/addon-vitest` for component tests (`pnpm --filter @capi/ui-docs test-storybook`, part of `pnpm test` and CI since #651: locally run `pnpm --filter @capi/ui-docs exec playwright install chromium` once). When adding or changing a primitive, update it in `packages/ui` (not `apps/web`) and add or adjust its story in `apps/ui-docs`.

**Prototypes** (#351): stories written to let the owner choose a direction live in `apps/ui-docs/src/prototypes/` only until the owner chooses. The PR that builds the chosen direction deletes them (and anything used only by them) and puts its screenshots in the PR or the issue instead; code comments and this file name the issue that holds the decision, never a prototype file.

## Containerisation

```bash
# Dev — starts PostgreSQL + Mailpit (apps run on the host)
docker compose up -d

# Production images built from this checkout, stack run locally under a throwaway
# project name (the dev stack is also called `capi`; never omit -p locally) and a DB_VOLUME of its own
CAPI_VERSION=local docker compose -p capi-local --env-file <env> \
  -f docker-compose.prod.yml -f docker-compose.build.yml up --build -d
```

`docker-compose.yml` exposes PostgreSQL on `localhost:5432` and Mailpit (SMTP `localhost:1025`, UI `localhost:8025`) with credentials matching the defaults in `apps/api/.env.example`.

Production stack (`docker-compose.prod.yml`, project `capi` in `/srv/capi`, the database volume named by `DB_VOLUME`, `finances_db_data` since #464 kept the data): no `ports:` on any service, hardened containers that never write outside `/tmp`, migrations and seed on every deploy. Details: [`docs/domain/containerisation.md`](docs/domain/containerisation.md). Staging (#421) is the same file plus the override `docker-compose.staging.yml` (project `capi-staging`, database `finances_staging`, web's `proxy` alias replaced): [`docs/domain/containerisation.md`](docs/domain/containerisation.md#staging-stack).

## Environment setup (API)

Copy `apps/api/.env.example` to `apps/api/.env` (`DATABASE_URL`, `JWT_SECRET`, `APP_URL`, `TRUSTED_PROXIES`, passkeys, remote MCP, SMTP, crypto prices); the web app reads `API_URL` and `TRUSTED_PROXIES` (`apps/web/.env.example`), never exposed to the browser. `JWT_SECRET` is required in production and at least 32 characters, or the API refuses to boot (#182). Every variable: [`docs/runbooks/local-setup.md`](docs/runbooks/local-setup.md#environment). Never put real credentials or real financial data in `.env.example`.
