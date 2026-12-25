---
name: capi-propre
description: Capi's clean code rules and their CI ratchet (pnpm arch:check), the 8 design patterns and when to use them, and how to split a long file or break a cycle safely. Use before a refactor, when a file passes 400 lines, when arch:check fails, or when code reaches into another domain.
---

# Clean code on Capi

The « Code propre » epic (#968) brings Capi to every clean code principle before friends and the public come in. `pnpm arch:check` (in `pnpm lint`) keeps today's exceptions from growing; this is the method. Figures and tools: [`docs/architecture/codebase.md`](../../../docs/architecture/codebase.md#code-health-report-969).

## The rules

1. **A file**: 400 lines warns, 600 is refused. A file in `arch-baseline.json` may only shrink.
2. **A function**: 80 lines; a React component (PascalCase function in a `.tsx`) 300.
3. **Complexity** 15 per function (if, ternary, case, loop, catch, `&&`, `||`, `??`), nested functions apart.
4. **Parameters**: 3 at most (constructors aside); more go in one object.
5. **No new cycle**: no API domain or web component folder importing one that imports it back, no file cycle.
6. **Facades**: another domain is imported through its `index.ts` only (`#/owed`, `#/components/owed`), a table through `#/database/schema`; `common`, `config` and `database` stay open.
7. A function in the baseline may only shrink (lines, parameters, complexity). It is found by `file name` (`Class.method`, `Outer › map callback`), never by line number.
8. Duplication (jscpd), unused code (knip) and loose numbers only warn for now (C9); don't add any.
9. **Boy scout**: leave a file you touch a little smaller or simpler. When a figure goes down, `pnpm arch:check` fails until `pnpm arch:check --update` lowers the baseline in the same PR.
10. **Pure rules** (#976): a business rule (recurring detection, a share's state, what an envelope pays, the forecast) is a pure function in a `*.rules.ts` beside the code that uses it: `readonly` inputs, a new value out, never an input changed in place; no database, clock, logger or random (today comes in as an argument); it may refuse with a 400. Its `*.rules.spec.ts` tests it without a database. The service around it reads, calls the rule, writes. A service method reads or writes, never both: a command returns nothing or what the write made (a new id, a count), and the controller then calls the query to answer, both in the request's one transaction (`EnvelopesController.update`); a preview is a read.

## The ratchet

- `pnpm arch:check` (after `pnpm generate`, about 15 s) prints `::error::` for each regression and lists what went down. `--update` only lowers figures, never adds an exception.
- `pnpm arch:report` prints every figure beside the baseline. `pnpm arch:report --baseline` resets everything: only with the owner's go-ahead.
- The Claude Code hook (`.claude/hooks/file-size.mjs`) warns after an edit that leaves a file over 400 lines or above its baseline.
- `arch-baseline.json` conflicts only when two PRs lower the same lines (#1427): take `main`'s, then `pnpm arch:check --update`.

## The 8 patterns, only for the problem they solve

| Pattern                           | Use it when                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| Module registry (`defineModule`)  | Menus, dashboard, MCP or settings list features by hand                                 |
| Module switch (guard)             | A user must be able to turn a feature off (ADR 0013): API 404, data kept                |
| Extension points (multi-provider) | A core screen or service calls optional domains by name (the transaction editor)        |
| Providers for aggregating views   | Dashboard, month close, notifications or forecast import many domains                   |
| In-transaction domain events      | A write must trigger other domains (import → recurring detection), still all or nothing |
| Facade `index.ts` per domain      | Other domains import its inner files (`owed/settled`, `recurring/detect`)               |
| Import adapters                   | A new file format: one reader per format, registered by its module                      |
| Pure core, imperative shell       | Business rules mixed with queries: pure `*.rules.ts` tested without a database          |

No pattern for its own sake: if the problem isn't there, don't add it.

## Facades

- A domain's `index.ts` exports only what others use, one `export { … } from './file'` per file, types as `export type`. Need one more name elsewhere: add it there, never import the inner file.
- Inside a domain, files import each other directly, never through their own `index.ts`.
- A facade must not close a cycle: if `#/b` would reach back the file importing it, the import stays direct and is listed in `arch-baseline.json` (`facadeBypasses`) until #972 breaks the cycle. `pnpm arch:check` names the cycle if you try. In Nest, such a cycle loads a guard or decorator as `undefined` (`WithoutOwnerScope is not a function`).
- Tests (`*.spec.ts`, `*.test.tsx`) may import inner files: they test them.
- Merging two imports from one facade can make a baseline file grow by its wrapped lines: move a small pure helper to a sibling file rather than raise the baseline.

## Splitting a long file

1. Green first: the file's specs pass, `pnpm arch:check` shows only this file.
2. Pick seams that change for one reason: pure rules, queries, mapping to DTOs, one sub-component or hook per part of a screen.
3. Move code without changing it: one commit that moves, then one that improves, so the diff can be read.
4. New files sit beside the old one (`recurring/detect.rules.ts`), are named after what they do, and stay under 400 lines.
5. Callers import the facade or the new file directly; no re-export chain left behind.
6. Specs of the moved code follow it; run them, then `pnpm check-types` and `pnpm arch:check --update`.
7. One file per PR when it is large: the owner reviews moves faster than rewrites.

## Breaking a cycle

- Find who needs whom: `pnpm arch:report` lists the pairs, `arch-report.json` the files.
- Move what both sides use (types, a pure helper) to the lower side or a shared folder (`common/`, `@capi/shared`).
- When the core calls an optional domain, invert it: an extension point or a domain event, never a direct import.
- A type-only import still counts.
- API (#972): a process going through several domains in one transaction lives above them (`transaction-edit/`); a domain needing work from one built on it offers a registry the other fills in `onModuleInit` (`AccountExtensions`), since a Nest module can't see the providers of a module importing it; a moved file keeps its baseline figures by renaming its keys in `arch-baseline.json`. Foreign keys alone (`*.schema.ts` → `*.schema.ts`) are counted apart (`tablePairs`).
- API libraries (#1151): `common`, `config` and `database` never import a domain (a parser a domain owns runs in that domain's module, like `EVM_RPC_URLS` in `CryptoModule`). `auth` sits under every domain (guards, `CurrentUser`): what it writes elsewhere at sign-up or for an invitation goes through `#/database/schema` (`recordAdminAction`, `noticeInvitationAccepted`, `database/default-categories/`), never through a domain that imports `#/auth`.
- Web (#975): the folders are layers, zero cycles. A piece used by several folders goes down to `shared`, `amount`, `dates`, `account-core` or `app-shell` (page chrome); navigation that reads pages lives in `app-nav`, on top. A lower folder that must show a higher one gets it handed in: a context (`TransactionEditorProvider` for the transaction editor) or a prop from the route (`TransactionsPage`'s `staleValues`).

## Pitfalls

- Renaming a function or moving it to another file changes its key: the old one counts as gone, the new one as new. A function over a limit can't be renamed or moved without being brought under it.
- An import moved past a facade into a new file counts as a new facade bypass: keep that import in the old file and pass the value in.
- ESLint `import/no-duplicates` forbids splitting an import to keep a baseline file from growing: move the helper to a sibling file instead.
- `arch:check` measures untracked files too (not ignored ones, #1072): delete a scratch `.ts` under `apps/` or `packages/` before running it.
- The baseline is never raised to get a PR through. A real need for an exception is a question for the owner.
