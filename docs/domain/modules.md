# Modules

The core everyone has and the modules each user switches on (decision: [ADR 0013](../adr/0013-modules.md), epic #978). This file says how it is built.

## In short

- **A switch hides, it never recomputes.** Off, a module's pages, routes, cards, notifications and tools leave; its rows stay and keep counting where they count (balances, `transaction_lines`, frozen month reports). No service that computes a figure reads a switch: the API's ESLint config refuses `userModulesTable` and `#/database/request-scope/module-switches` outside `src/modules/`, `src/database/` and `src/data-export/`.
- **One registry**: `packages/shared/src/modules.ts` (`@capi/shared/modules`): one `defineModule` manifest per module (id, label, explainer, `dependsOn`, `defaultOn`, pages, dashboard cards, notification kinds, MCP tools) and the helpers `moduleStates`, `switchModule`, `dependenciesOf`, `dependentsOf`, `moduleOfPath`. The web app imports the source; the API requires its compiled copy (`dist/modules.js`, built by the package's `prepare` on every install and by its `build`).
- **Switches**: `user_modules` (#980), one row per module the user switched; no row = the default. The users there at migration `0107` got every module on; the demo users too (`switchEveryModuleOn`, `database/demo/demo-user-settings.ts`). The schema, `moduleIsOn` and `@RequiresModule` live in `database/` (the request scope reads them; `database` imports no domain service), the routes in `modules/`. An admin account has no modules.
- **Dependencies**: on switches on what a module depends on, off switches off what depends on it (`switchModule`); the database refuses a module on with a dependency off at the end of the transaction (`user_modules_follow_dependencies`, the list in `module_registry()`). A new module adds its manifest and, in its own migration, a new `module_registry()`; `modules.service.spec.ts` fails while the two differ.

## API

- `GET /api/modules`: every module, on or off (tokens may read). `PATCH /api/modules` `{ id, enabled }`: switches it with what it carries and returns `changed` (session only).
- `@RequiresModule('<id>')` on a module's controllers: while it is off, every route answers **404** for that user only, checked by `OwnerScopeInterceptor` before the path ids. A convenience, never a security boundary: row-level security stays the lock.
- Controllers by module: subscriptions `recurring`; shared-expenses `owed` (contacts, receivables, shares) and `owed/linked`; shared-budget `shared-budgets`; envelopes `envelopes`; investments `investments`, `positions`, `dividends`; crypto `crypto`, its holdings, pending movements, wallet keys and tokens, `crypto-imports`, `crypto-movements`; documents `documents`, `drive`; salary `payslips`; forecast `forecast`; month-close `month-close`; year-review `year-review`. `accounts/:id/snapshots` stays core (a balance-only account, #775).
- `modules.figures.spec.ts`: on the demo's data set, every row and `transaction_lines` are the same with every module off and on.

## Web

- `_app.tsx` calls `requireModuleOf(pathname)` (`lib/module-guard.ts`): a page of a switched-off module redirects to Réglages (Réglages › Modules from #981). Only a module's page asks the API.
- Navigation, dashboard cards, the transaction editor's sections, notifications and the MCP read the registry from #982; until then a core screen that calls a switched-off module's route gets its 404 (no existing user is affected: everyone there has every module on).
