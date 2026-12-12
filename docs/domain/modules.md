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

- `_app.tsx` calls `requireModuleOf(pathname)` (`lib/module-guard.ts`): a page of a switched-off module redirects to Réglages › Modules on its card (`/settings/modules?module=<id>`, ringed and scrolled to). Only a module's page asks the API.
- **Réglages › Modules** (#981, the owner's « B · Vignette », `components/modules-settings/`): one card per module, in the titled sections of `MODULE_GROUPS` (registry: Au quotidien, À plusieurs, Épargne, Papiers, Bilans; every module without a parent in one, checked by the page's spec counting one switch per module), its small picture (`ModulePicture`: a drawing of its screen in its colour, `MODULE_COLOURS`), its label, its `explainer` (a few words, not a sentence) and a switch saved at once (`PATCH`, then `router.invalidate()` so the nav and guards read it). A module that depends on another sits in a hollow (`glass-bar`) inside its parent's card, under its first `dependsOn`, greyed and locked while the parent is off; switching a parent off asks first when it takes children that are on. A new module adds its drawing and colour there. The confirmation is visual too (`ModuleOffDialog`: the greyed pictures of what goes off, « Rien n’est effacé »).
- **Placements' kinds** (#981, migration `0110`): PEA (`pea`), Assurance vie (`life-insurance`), Compte-titres (`securities`) and Crypto depend on Placements. `0110` kept everything visible: Crypto on switched Placements on, Placements on switched the three kinds on. What each kind hides (its account type offered, its screens) is wired by #983; until then their switches hide nothing. Linked from Réglages, section « Mon Capi »; not for the admin account.
- `_app.tsx` reads the user's modules once per navigation (beside the user) and gives them to every page (`lib/modules.tsx`: `ModulesProvider`, `useModules`, `useModuleOn`; unknown counts as on, so a component's test needs nothing).
- From #982 the core hides what a switched-off module brings: the sidebar and Menu (`shownNavGroups`; « Bilans » opens the year without the month close), the dashboard's cards (`isElementShown`; a hidden card stays in the saved layout, after the others once the editor saves), Bilans' « Mois · Année » tabs, Réglages › Notifications (`isKindShown`), and each core screen's part of a module: its query gets `enabled: useModuleOn(id)` and its section or row leaves (transaction editor and row flags, Budget's subscriptions and shared budgets, account envelopes, Drive, the vault from imports and the quick-add sheet…). Never a figure: Budget keeps its prepared amounts, only the subscriptions' monograms leave.

## Notifications

`NotificationsService.notify` sends nothing of a kind whose module is off (`notificationKindIsOn`, `database/request-scope/module-switches.ts`; the notifications' sender is the one service outside `modules/`, `database/` and `data-export/` the lint lets read a switch).

## MCP

`GET /api/modules` also gives `mcpToolsOff`, the tools of the modules off, derived from the registry (the MCP server keeps no copy). The remote adapter leaves them out of `tools/list` (one more API call per list only), the stdio server at start; a tool called anyway gets the API's 404, which `runTool` turns into « module coupé ». A core tool reading a module's route takes its 404 as « nothing » (`unlessModuleOff`, `apps/mcp/src/api/modules.ts`): `accounts_overview` without envelopes, `savings_and_goals` without investments or envelopes. `modules.service.spec.ts` checks every registry tool exists in `apps/mcp/src/tools/`.
