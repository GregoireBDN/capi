# The codebase in detail

The monorepo, commands, API and web architecture, MCP server, component library and containers, as `CLAUDE.md` stated them before #692 (it now keeps a line or two each and links here). The « Authenticated layout », « Styling » and « Mobile » paragraphs stay in `CLAUDE.md`.

## In short

Moved word for word from `CLAUDE.md` by #692, which keeps each rule in a line or two and links here.

### Monorepo structure

pnpm + Turborepo monorepo with five apps and three shared packages:

- `apps/api` — NestJS backend (Fastify adapter), port 4000, all routes prefixed with `/api`
- `apps/web` — React 19 + TanStack Start (SSR), port 3000
- `apps/ui-docs` — Storybook v9 for the `@capi/ui` component library, port 6006
- `apps/mcp` — `@capi/mcp`, local MCP server (stdio) for Claude Desktop / Claude Code, see MCP server below
- `apps/mobile` — `@capi/mobile`, the Expo phone app being built (ADR 0015, [`docs/domain/mobile-app.md`](../domain/mobile-app.md))
- `packages/shared` — `@capi/shared`, what several apps use: Zod schemas, the module registry, and the [rules shared by the web and phone apps](#shared-rules-1329)
- `packages/ui` — `@capi/ui`, the Radix + Tailwind component library consumed by `apps/web` and documented by `apps/ui-docs`
- `packages/config-typescript` — shared TypeScript configs (`base.json`, `nestjs.json`, `react.json`)

### Commands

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

**Demo data** (#219, [`docs/runbooks/local-setup.md`](../runbooks/local-setup.md#demo-data)): `pnpm db:demo [--reset | --if-empty]` seeds a verified owner `usertest@finances.test` / `usertest`, a second user `amitest@finances.test` (same password) and ~14 months of synthetic data, on throwaway databases only (it refuses `finances` and production). Use it for manual and UX checks; keep it in step with the schema when a migration adds data the pages rely on.

**Testing note**: both apps use **Vitest**. The API's `vitest.config.ts` runs in a Node environment and picks up `src/**/*.spec.ts`; use `pnpm --filter @capi/api test` (or the single-file form above). The web app uses Vitest + Testing Library (`jsdom`), plus Playwright for E2E (`pnpm --filter @capi/web test:e2e`).

**Test database**: API specs never touch the app database. `apps/api/vitest.config.ts` gives the workers `DATABASE_URL` = `TEST_DATABASE_URL`, or the app database name + `_test` (`finances` → `finances_test`), and refuses to run if both point at the same database. Its global setup (`apps/api/vitest.test-database.ts`) creates that database if missing and applies the migrations, so Postgres must be running (`docker compose up -d`). Database specs run inside transactions that are rolled back; never connect them to another URL. When running servers by hand for manual checks, use a throwaway database too (e.g. `createdb finances_scratch`), never `finances`.

### Typed API client (codegen pipeline)

The web app talks to the API through a **generated, type-safe client** — do not hand-write fetch calls or edit the generated output. `pnpm generate` writes `apps/api/openapi.json` from the Nest app, then the client in `apps/web/src/api/` (`@hey-api/openapi-ts`); `build` and `check-types` depend on it. Regenerate after changing API DTOs/controllers and annotate endpoints with `@nestjs/swagger` decorators. Swagger UI and the document are served **outside production only** (#180). Details: [`docs/architecture/typed-api-client.md`](typed-api-client.md).

### API architecture (NestJS)

Standard NestJS module structure: each domain has a `*.module.ts`, `*.controller.ts`, `*.service.ts` and `*.schema.ts` (Drizzle tables). Base modules: `Auth`, `User`, `Email`, `Database`, `Health`. Finance domains (accounts, imports, transactions, categories, budgets, snapshots, ...) follow the same layout, one module per domain.

**Facades** (#971): each domain's `index.ts` is its public surface, exporting only what other domains, `app.module.ts` or `main.ts` use; import a domain as `#/owed`, never `#/owed/settled`. Tables are imported from `#/database/schema` (a `*.schema.ts` may import another for its foreign keys). `common`, `config` and `database` are shared libraries, open file by file. The same holds on the web for each folder of `src/components/` (`#/components/owed`). An import that would close a cycle through a facade stays direct and is listed in `arch-baseline.json` until #972 breaks the cycle. **Cycles** (#972): a domain never reaches back into one built on it. A process that goes through several domains in one transaction lives above them in its own folder (`transaction-edit/`: transactions, money owed, recurring items, envelopes); a domain that needs work from one built on it offers an extension point the other fills when it starts (`AccountExtensions.registerWalletKeys`, filled by crypto; `TransactionExtensions.registerPrepaidSuggestions`, filled by recurring; `RecurringExtensions.registerShares`, filled by owed; `NotificationsService.notices.registerClaims`, filled by owed, #1150; a service made by hand gets them as an argument, e.g. `new RecurringService(database, recurringShareHooks)`), checked by `app.extensions.spec.ts`; a pure helper several domains share goes to `common/` (`calendar-date.ts`, `end-of-day-balance.ts`, the bank label normalization `labels/label.ts`, the series keys `labels/series-key.ts`, `match-tolerance.ts`, the computed state of a share `receivable-state.rules.ts`, its refusals `share-messages.ts` and its arithmetic `shares.ts`) and a list of account types to `database/schema/domain-enums.ts`. **Pure rules** (#976): a business rule is a pure function in a `*.rules.ts` beside its service, on `readonly` inputs, tested without a database by its `*.rules.spec.ts`: recurring detection (`recurring/detect.rules.ts`) and edits (`recurring/update.rules.ts`), a share's state (`common/receivable-state.rules.ts`), the month's expected repayments (`owed/expected.rules.ts`), what an envelope pays (`envelopes/attribution.rules.ts`) and the forecast (`forecast/project.rules.ts`). A service method reads or writes, not both: a command returns nothing or what it made (a new id), and the controller calls the query that answers (`envelopes`, `owed`, `recurring`).

**Database**: `DatabaseService` exposes `db` (a Drizzle `PostgresJsDatabase`). All tables extend `coreColumns` (`database/schema/core.schema.ts`: `id` UUID, `createdAt`, `updatedAt`). **Instants are `timestamptz`**, never `timestamp` without time zone; a migration creating a table adds its `<table>_set_updated_at` trigger. **The database enforces what the services guarantee** (#367, ADR 0005 R3), one spec per constraint in `constraints.spec.ts`. Export every schema from `database/schema/index.ts` and import from there. Details (the triggers, every check constraint, `bankRows`), ER diagrams and invariants: [`docs/architecture/data-model.md`](data-model.md#database-conventions); the consolidation of #362 is [ADR 0005](../adr/0005-data-model-consolidation.md).

**Seed data**: `pnpm db:seed` runs `apps/api/src/database/seed.ts` (each user's default categories, idempotent; sign-up seeds the new user's, ADR 0009); categories are referenced by `slug`, never by display name. Details: [`docs/domain/categorization.md`](../domain/categorization.md#categories-and-seed-data).

**Auth (single user)**: password auth plus passkeys, no OAuth sign-in, no public sign-up once the owner exists. Use `@UseGuards(JwtGuard)` on every non-public route and read the user with `@CurrentUser()`. Read and set the session cookies only through the helpers of `auth/session-cookies.ts`. Routes that hand over or destroy the account need a fresh session (`FreshAuthGuard`). Personal access tokens and remote MCP OAuth tokens are read-only and deny-by-default for writes: a non-GET route is refused to tokens unless it declares `@TokenAccess('write')` (or `'read'` for a POST that saves nothing); `@TokenAccess('none')` locks a route to the session; never put `@TokenAccess('write')` on deletes, account or auth changes, or imports other than the bank CSV preview and commit; the routes open to tokens are the `TOKEN_MUTATING_ROUTES` allow-list of `app.routes.spec.ts`. Details (sessions, cookies, refresh rotation, passkeys, access tokens, remote MCP OAuth, SSR session renewal): [`docs/domain/auth-and-sessions.md`](../domain/auth-and-sessions.md).

**Email**: `EmailModule` renders React Email templates (`apps/api/src/email/templates/*.tsx`) with `@react-email/render` (not the `react-email` CLI) and sends them with `nodemailer` over SMTP, always through `EmailService.sendMail` (#677: HTML + plain text, logo attached inline never loaded from a URL, retries, logs with the kind and error class only; SMTP down never fails `/api/health`). In dev, SMTP points at **Mailpit** (`localhost:1025`, web UI at `localhost:8025`) started by `docker compose`. Details: [`docs/domain/emails.md`](../domain/emails.md).

**Request bodies**: the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) validates every DTO; JSON bodies nested deeper than 32 levels are refused with 400 before it runs (`common/http/json-depth.ts`, a Fastify `preValidation` hook, #182), since the pipe walks bodies recursively. A NUL character anywhere in a JSON body, query string or path parameter is refused the same way, with a 400 naming the field (`common/http/nul-characters.ts`, #823: Postgres refuses `\0` in text, which ended in a 500). A body field that may be left out but is never `null` takes `@IsOmittable()` (`common/omittable.ts`) instead of `@IsOptional()`, which lets `null` through; a nested object takes `@IsObject()` beside `@ValidateNested()`, which accepts an array. Only `application/json` bodies are read, plus `multipart/form-data` on the upload routes: a form-encoded or `text/plain` body, which another site can send without a preflight, gets 415 (`config/fastify-adapter.ts`, #825); the remote MCP adapter turns OAuth clients' form posts into JSON before they reach the API.

**Health**: `HealthModule` exposes `GET /api/health` (Terminus), checking the database and, when SMTP is configured, SMTP. The production healthchecks and the deploy script rely on it.

**Calendar** (#813): Europe/Paris « today » and « this month » and every day or month arithmetic on `YYYY-MM-DD` / `YYYY-MM` strings come from `common/calendar.ts` only (`parisToday`, `parisMonth`, `addDays`, a signed `daysBetween` and `absoluteDaysBetween`, `shiftMonth`, `monthEnd`…). Every month or date the API takes in (query, path, body) is checked against the same rule there (#861): `MONTH_PATTERN`, `DAY_PATTERN` and `isCalendarDate`, years 1900 to 2100 only (Postgres has no year 0, which ended in a 500); DTOs use them (or `CalendarDate()` / `ParseCalendarDatePipe` from `common/calendar-date.ts`), never a regex of their own. Integer division half to even is `common/decimal.ts` (`divideHalfEven` for bigint, `divideIntHalfEven` for number).

**Path alias**: `#/*` resolves to `./src/*` in both the API and web apps.

### Web architecture (TanStack Start)

File-based routing via TanStack Router — routes live in `apps/web/src/routes/`. `routeTree.gen.ts` is auto-generated; never edit it manually. The root layout is `routes/__root.tsx`.

**UI components**: live in the shared `@capi/ui` package (`packages/ui/src/components/`), Radix UI primitives styled with Tailwind CSS v4. Import them from `@capi/ui`. Use the `cn()` helper (`@capi/ui/lib/utils`, clsx + tailwind-merge) for class merging. App-specific composite components stay under `apps/web/src/components/`.

**Component folders in layers** (#975): no two folders of `src/components/` import each other, and no chain of them loops back (zero web cycles in `pnpm arch:report`). What many folders use sits low: `shared` (account type names and icons, the « À revoir » search, chips, `StateDisc`, the dashboard card header and its keys, `LegalLinks`), `amount` (the amount fields), `dates` (the strip of days), `account-core` (an account's queries, details, movements and `InvestmentSummary`, what the investment modules need without the account pages), `app-shell` (the page chrome: `PageHeader`, page actions, scrolling). Pages and modules sit above them, and on top `app-nav` (header, sidebar, tab bar, Menu, account menu, « + » sheet, month bar), which reads the pages' badges. Two ways up stay open where a lower folder shows a higher one: the transaction editor (`ManualTransactionSheet`, `expenses`) is handed to rows and pages by `TransactionEditorProvider` in `routes/_app.tsx` (`transactions/editor-slot.tsx`; a test that opens it wraps its tree in the provider), and a page receives a higher folder's block from its route as a prop (`TransactionsPage`'s `staleValues`). Method: the `capi-propre` skill.

#### Shared rules (#1329)

A rule both the web app and the phone app need has one source, a file of `packages/shared/src/` imported by its name (`@capi/shared/money`):

| File                                                                                                                | Rules                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `money`, `amount-text`                                                                                              | Cents as euros, whole, signed (« −12,50 € ») or compact; a calendar date                                                                                                                                                                                                                                                                                                           |
| `amounts`                                                                                                           | Amounts typed or pasted, into integer cents and back                                                                                                                                                                                                                                                                                                                               |
| `calendar`, `days`, `durations`                                                                                     | Today and this month in Europe/Paris, months and days named, moved and counted                                                                                                                                                                                                                                                                                                     |
| `period`, `month-state`                                                                                             | How far a month's data goes and what it is compared with, in words                                                                                                                                                                                                                                                                                                                 |
| `transaction-labels`, `transaction-changes`                                                                         | A row's label and account, its day's total, how it reads after a change                                                                                                                                                                                                                                                                                                            |
| `transaction-search`, `transaction-edit`                                                                            | The filters and sorts of « Opérations », what an edited row sends to the API                                                                                                                                                                                                                                                                                                       |
| `transaction-draft`, `transaction-split`                                                                            | The editor's whole draft, its save and its undo; the parts of a split                                                                                                                                                                                                                                                                                                              |
| `shares`                                                                                                            | Who shares an expense and each part, in cents rounded half to even                                                                                                                                                                                                                                                                                                                 |
| `subscription-follow`                                                                                               | An expense followed as a subscription or paid in advance, its monthly part                                                                                                                                                                                                                                                                                                         |
| `recurring`, `recurring-page`                                                                                       | Abonnements: groups and sections, the total, a row, a cancellation                                                                                                                                                                                                                                                                                                                 |
| `recurring-draft`, `year-ahead`                                                                                     | A recurring item's draft and save; the year's quarterly and yearly charges                                                                                                                                                                                                                                                                                                         |
| `new-subscription`, `set-aside`                                                                                     | A subscription added by hand or its change of plan; what the year's big charges ask to set aside                                                                                                                                                                                                                                                                                   |
| `subscription-mark`, `brand-match`, `category-icon-labels`                                                          | A subscription's logo, icon or initial; the brand found from a name; the icons' French names                                                                                                                                                                                                                                                                                       |
| `crypto-format`, `crypto-colors`, `crypto-portfolio`                                                                | Exact decimal quantities and prices as text; a coin's colour; the Crypto page's split, curve, cards and account freshness                                                                                                                                                                                                                                                          |
| `crypto-account`, `crypto-wallet-sync`, `crypto-pending`, `crypto-holding-form`, `investment-movements`, `invested` | A crypto account's page: its lines by asset, a line's words, costs, a wallet's freshness, the curve's ranges, « À préciser », a line's editor, the movements; where an invested amount comes from                                                                                                                                                                                  |
| `crypto-sources`, `crypto-wallet-keys`                                                                              | A crypto account's source: its names, a public key's shape checked as typed, why the API refused a key or a token; the keys and the source as typed, what is sent, a saved key and a token in words                                                                                                                                                                                |
| `manual-entry`, `people`, `monthly-charges`                                                                         | An entry made by hand: its sign, its accounts, the meal vouchers' cap; who a picker offers, a contact's colour and initials; « Chaque mois »                                                                                                                                                                                                                                       |
| `captures`                                                                                                          | A payment noted on the phone: its source, its kind, a foreign amount, the accounts a card pays from                                                                                                                                                                                                                                                                                |
| `categories`, `plural`, `discreet`                                                                                  | Categories a picker offers, « 3 opérations », whether amounts are hidden (Mode discret)                                                                                                                                                                                                                                                                                            |
| `password`, `proof-of-work`                                                                                         | What a new password must be, the text a proof of work is searched on                                                                                                                                                                                                                                                                                                               |
| `modules`                                                                                                           | The modules, and those the welcome screen offers                                                                                                                                                                                                                                                                                                                                   |
| `dashboard`, `todos`, `shared-budgets`                                                                              | The dashboard's elements and what each shows of a list, « À faire » line by line                                                                                                                                                                                                                                                                                                   |
| `owed`, `owed-ledger`, `owed-item`, `repayment-form`, `transfer-recap`, `recap-layout`                              | « Dépenses partagées »: a person's line, « Les comptes » flow by flow, an item's words and the transfers that can repay it, what a transfer repays and its ticks, the transfer a refund asks for, the blocks and lines of its picture to share                                                                                                                                     |
| `budget`, `budget-plan`                                                                                             | What a budget line says, the fixed ones, the big figure; a plan's draft, the proposals                                                                                                                                                                                                                                                                                             |
| `accounts`, `net-worth`                                                                                             | Patrimoine: a row of the account list, the crypto accounts as one row, a signed rate; the net worth's month ends, its change, its squares and its breakdown                                                                                                                                                                                                                        |
| `reserves`                                                                                                          | Réserves: when a reserve is full, how far it is filled, its part of the month, the cushion in months of expenses, which reserves can be moved                                                                                                                                                                                                                                      |
| `envelopes`, `envelope-steps`, `estimate`, `account-envelopes`, `palette`                                           | An envelope in words: its due day, its plan, what to put aside each month, how far its estimate is paid, the account money is taken from and why a move is refused; the steps of a new envelope and what each one misses; an estimate's draft, margin and lines; an account's split key, what to reduce, a move between envelopes; the colour swatches of categories and envelopes |
| `account-page`, `account-values`                                                                                    | An account's page: the balance's month ends as a curve, the day it is up to, the statement to import, its statements and recurring debits in words; its typed values by kind, the editor's words, « Mes soldes »                                                                                                                                                                   |
| `account-form`, `account-deletion`, `reauth`                                                                        | The account form: the types offered, what each starts from, what blocks saving, what is sent; what goes with a deleted account and the name to type; the API's word for a sign-in too old                                                                                                                                                                                          |

- **Move, never copy**: a phone screen that needs a rule of `apps/web/src` moves its file there with its test, updates the web's imports in the same PR, and leaves no re-export behind. A hook, a component or a rule only one app needs stays in its app.
- **Plain functions only**: no React, no DOM (`lib` has none, so the type check refuses it), no request, no storage, today given as an argument or read by `currentDay()`.
- **No API types**: each app generates its own client, so a rule declares the few fields it reads (`MonthPeriod`, `EditableRow`) and the DTOs fit it.
- **The iPhone's engine** (Hermes) lacks a few `Intl` options: no `signDisplay`, no compact notation, no `NumberFormat.formatToParts` ([list](https://github.com/facebook/hermes/blob/main/doc/IntlAPIs.md)). Write that part by hand and test it against `Intl`.
- The API does not import these files (they are not compiled for it); it keeps its own `common/`.

**Auth state**: client auth context in `apps/web/src/lib/auth-context.tsx`; theme via `apps/web/src/lib/use-theme.ts`.

**API access (same-origin proxy)**: `routes/api/$.ts` (`lib/api-proxy.ts`) forwards every `/api/*` request to `API_URL`; the browser client uses relative `/api/...` URLs, server-side code calls `API_URL` (`lib/server-api.ts`). Never point the browser at the API origin: the session cookies must stay on the web origin. Body limits, headers: [`docs/domain/containerisation.md`](../domain/containerisation.md#same-origin-api-proxy).

**Client IP**: per-IP rate limits use the real client IP, believed from `X-Forwarded-For` only from `TRUSTED_PROXIES`; never publish the API port. Details: [`docs/domain/containerisation.md`](../domain/containerisation.md#client-ip-trusted-proxies).

**Mobile layout conventions** (the 22px root: `rem` is ~1.4× the usual, breakpoints stay in 16px units; details in [`docs/domain/web-mobile-layout.md`](../domain/web-mobile-layout.md#mobile-layout-conventions); checked on every web or UI pull request by `mobile-layout.yml`, #668, only new failures fail):

- **Touch targets ≥ 44×44 px** (`touch-hitbox`), adjacent hit areas never overlapping.
- **No horizontal page scroll down to 320px**: amounts never break inside, labels beside a value keep their words, tabular data scrolls inside its card.
- **Cards in a row keep their own height** (`items-start`); only KPI tiles share a row height.
- **Centred to the pixel** (#563): a label in a control is centred on its capitals (`cap-trim`), a count or icon on its ink, within 0.5px, checked by Storybook's « Foundations / Alignement » ([rule](../domain/web-conventions.md#centring-to-the-pixel)).

#### PWA

Installable PWA with a small hand-written service worker that caches only the static app shell: **never** `/api/*`, pages or anything private (do not add runtime caching of pages or API responses). Pages and the API answer `no-store`; every page carries a strict CSP (never `'unsafe-inline'` or `'unsafe-eval'` in `script-src`; a new inline script goes in `lib/inline-scripts.ts`). Local, staging and production are told apart at runtime only (#454, #581), by the web service's `APP_ENVIRONMENT` (`local`, `staging`, `production`; unset: `local` outside a production build, else production): staging has a yellow header (`env-banner`) with « Staging », its own manifest, yellow icons and `theme-color`; a local server a hatched violet one (`env-banner-local`) with a laptop; production needs no variable and shows only the name. Details: [`docs/domain/pwa.md`](../domain/pwa.md).

### MCP server (`apps/mcp`)

Local MCP server for Claude Desktop / Claude Code (official TypeScript SDK, stdio transport, setup in [`apps/mcp/README.md`](../../apps/mcp/README.md)). Configured with `CAPI_API_URL` and `CAPI_API_TOKEN` (a personal access token: `read` for the read tools, `write` for the write tools); the names before #464, `FINANCES_API_URL` / `FINANCES_API_TOKEN`, are still read when the new ones are unset. `CAPI_API_URL` must be `https`, except for localhost, `127.0.0.0/8`, `::1`, a name with no dot (a Docker service), the tailnet (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`, `*.ts.net`) (#837): the token never travels in clear. Rules:

- **API only**: tools call `/api/*` with `Authorization: Bearer`, never the database or `apps/web` code. Read tools (`GET`, plus the read-only `POST /budgets/suggest`) keep working with a `read` token; write tools get a clear "lecture seule" error with one.
- **Write tools** never change anything without `confirm: true` (a preview first) and there are no delete tools.
- **Privacy**: stdout is the MCP channel (ESLint forbids `console.log`); stderr gets only a tool name and an HTTP status, never arguments, outputs, amounts, labels or the token.
- **Skill** `skills/capi/` (#497): the methods (bilan du mois, statement import, investments…) live there, not in tool descriptions; `src/skill.test.ts` checks the tools it names and keeps the definitions under a size budget.

Details (every tool, imports, month close, money owed, investments, output format, remote transport, tests): [`docs/domain/mcp.md`](../domain/mcp.md).

### Component library (`@capi/ui` + `apps/ui-docs`)

`packages/ui` is the single source of truth for primitives. It exports components individually (`@capi/ui/components/*`), the barrel (`@capi/ui`), `./globals.css` and `./lib/utils`. `apps/ui-docs` is a Storybook v9 (react-vite) instance documenting these components, with `@storybook/addon-vitest` for component tests (`pnpm --filter @capi/ui-docs test-storybook`, part of `pnpm test` and CI since #651: locally run `pnpm --filter @capi/ui-docs exec playwright install chromium` once). When adding or changing a primitive, update it in `packages/ui` (not `apps/web`) and add or adjust its story in `apps/ui-docs`.

**Prototypes** (#351): stories written to let the owner choose a direction live in `apps/ui-docs/src/prototypes/` only until the owner chooses. The PR that builds the chosen direction deletes them (and anything used only by them) and puts its screenshots in the PR or the issue instead; code comments and this file name the issue that holds the decision, never a prototype file.

### Containerisation

```bash
# Dev — starts PostgreSQL + Mailpit (apps run on the host)
docker compose up -d

# Production images built from this checkout, stack run locally under a throwaway
# project name (the dev stack is also called `capi`; never omit -p locally) and a DB_VOLUME of its own
CAPI_VERSION=local docker compose -p capi-local --env-file <env> \
  -f docker-compose.prod.yml -f docker-compose.build.yml up --build -d
```

`docker-compose.yml` exposes PostgreSQL on `localhost:5432` and Mailpit (SMTP `localhost:1025`, UI `localhost:8025`) with credentials matching the defaults in `apps/api/.env.example`.

Production stack (`docker-compose.prod.yml`, project `capi` in `/srv/capi`, the database volume named by `DB_VOLUME`, `finances_db_data` since #464 kept the data): no `ports:` on any service, hardened containers that never write outside `/tmp`, migrations and seed on every deploy. Details: [`docs/domain/containerisation.md`](../domain/containerisation.md). Staging (#421) is the same file plus the override `docker-compose.staging.yml` (project `capi-staging`, database `finances_staging`, web's `proxy` alias replaced): [`docs/domain/containerisation.md`](../domain/containerisation.md#staging-stack).

### Environment setup (API)

Copy `apps/api/.env.example` to `apps/api/.env` (`DATABASE_URL`, `JWT_SECRET`, `APP_URL`, `TRUSTED_PROXIES`, passkeys, remote MCP, SMTP, crypto prices); the web app reads `API_URL` and `TRUSTED_PROXIES` (`apps/web/.env.example`), never exposed to the browser. `JWT_SECRET` is required in production and at least 32 characters, or the API refuses to boot (#182). Every variable: [`docs/runbooks/local-setup.md`](../runbooks/local-setup.md#environment). Never put real credentials or real financial data in `.env.example`.

## Code health report (#969)

`pnpm arch:report` (after `pnpm generate`) measures what the « Code propre » epic (#968) brings down: it prints a summary beside the committed baseline and writes the full lists to `arch-report.json` (git-ignored); `pnpm arch:report --baseline` rewrites `arch-baseline.json` from scratch (only with the owner's go-ahead: it accepts every figure as it is). The measures live in `scripts/arch/measure.mjs`. It reads paths, names and counts only, never code. Source files are the `.ts` / `.tsx` under `apps/*/src` and `packages/*/src`, minus tests, stories, `testing/` helpers, fixtures and generated files, tracked or not yet added (never git-ignored ones, each path once, #1072). Tools: dependency-cruiser, jscpd and knip (`knip.json`), pinned exactly as root dev dependencies. Each figure:

- **API domains importing each other**: pairs of folders under `apps/api/src` where each imports the other (type imports included), a cycle a domain can't be lifted out of.
- **API domains whose tables reference each other** (#972, owner's choice): pairs that import each other only through foreign keys (`*.schema.ts` → `*.schema.ts`), counted apart and still ratcheted: they follow the data model, every table meeting in `database/schema`, not a dependency of the code.
- **API domains importing `database` and imported by it**: the same pairs with `database`, which holds every domain's schema and the demo seed, counted apart.
- **Web component folders importing each other**: the same for the folders of `apps/web/src/components`.
- **Mobile folders importing each other** (#1326): the same for the folders of `apps/mobile/src`, which have no facade. Checked by the ratchet, not in the printed summary.
- **Fan-in / fan-out**: per domain, how many other domains import it / it imports; a high fan-in domain must stay stable, a high fan-out one is fragile.
- **Files over 400 / 600 / 800 lines**: source files longer than each threshold (CLAUDE.md's small-file goal).
- **Imports past a facade** (#971): an import from outside an API domain or web component folder (another domain, a route, `app.module.ts`) to any of its files but `index.ts`; libraries (`common`, `config`, `database`) are open, and a `*.schema.ts` may be imported by another schema file or a library.
- **File cycles**: files that import each other through a chain (dependency-cruiser), generated files aside.
- **Functions over 80 lines (components 300)**: functions, methods and arrows whose body spans more than 80 lines; a React component (a PascalCase function in a `.tsx`) may span 300. A function is named `Class.method`, after its variable, or `Outer › map callback` / `Outer › onClick handler`.
- **Functions with complexity over 15**: 1 plus each `if`, ternary, `case`, loop, `catch`, `&&`, `||`, `??` and logical assignment, nested functions counted apart (ESLint's `complexity`).
- **Functions with more than 3 parameters**: constructors aside, since Nest injects its dependencies there.
- **Duplicated blocks / lines (%)**: copies jscpd finds (its defaults: 50 tokens, 5 lines) between two source files, and their lines over all source lines.
- **Unused files, exports, exported types, enum members, dependencies (knip)**: code and packages nothing reaches from the entry points; **used but not listed** counts packages and binaries a file uses that no `package.json` declares.
- **Number literals outside named constants**: numbers other than 0 and 1 that are not the value of a `const` (directly or in a constant table), an enum member or a type.

## Code health ratchet (#970)

`pnpm arch:check`, the last step of `pnpm lint`, measures the same figures and compares them with `arch-baseline.json`, the list of today's exceptions (`scripts/arch/ratchet.mjs`, tested by `scripts/arch/arch.test.mjs`):

- **Refused**: a new mutual import between API domains (or with `database`) or web component or mobile folders, a new import past a facade, a new file cycle, a file not in the baseline over 600 lines, a function not in the baseline over its limit (80 lines, component 300, 3 parameters, complexity 15), and any growth of a file or function the baseline lists. Functions are found by `file name`, not by line number.
- **Warned**: a file not in the baseline over 400 lines, and a rise of duplication, unused code or loose numbers (they become guards with C9).
- **Lowered**: a figure that went down fails too, until `pnpm arch:check --update` lowers the baseline in the same PR. `--update` never adds or raises an exception.

The method (rules, patterns, splitting a file, breaking a cycle) is the `capi-propre` skill; a Claude Code hook (`.claude/settings.json`, `.claude/hooks/file-size.mjs`) warns after an edit leaves a source file over 400 lines or above its baseline.
