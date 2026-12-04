---
name: capi-migration
description: How to change Capi's database schema safely, from the Drizzle schema to the constraint specs. Use whenever a change adds or alters a table, a column, an enum, a constraint, a trigger or a row-level security policy in apps/api.
---

# A migration on Capi

Rules: [`CLAUDE.md`](../../../CLAUDE.md) › Several users and Workflow conventions (« Every business rule is also a database rule », in full in [`docs/runbooks/workflow.md`](../../../docs/runbooks/workflow.md)), [`docs/architecture/data-model.md`](../../../docs/architecture/data-model.md#database-conventions), [`docs/domain/several-users.md`](../../../docs/domain/several-users.md), [ADR 0005](../../../docs/adr/0005-data-model-consolidation.md) and [ADR 0009](../../../docs/adr/0009-several-users.md). This is the method.

## 0. Before starting

- **One migration at a time** in the whole project: check open PRs for a new file under `apps/api/drizzle/`. If one is open, its number will clash: plan to renumber yours after it merges (`pnpm db:generate` again on top of `main`).
- Read the feature's `docs/domain/` file and the tables it touches in `data-model.md`.

## 1. Schema

- Edit or add the `*.schema.ts` of the domain; export it from `apps/api/src/database/schema/index.ts`.
- A new table: `...coreColumns` (`timestamptz` only), and if it is private data, `user_id` via `ownerColumn()` (default `app_user_id()`, `ON DELETE CASCADE`).
- Money in integer cents (`bigint` / `integer`), dates as `date`, exact decimals as `numeric` strings. Never a float.

## 2. Generate, then complete the SQL by hand

`pnpm db:generate`, then add to the generated file what Drizzle does not write:

- `CREATE TRIGGER "<table>_set_updated_at" … EXECUTE FUNCTION set_updated_at();` for a new table.
- Private table: `UNIQUE (id, user_id)` if other tables point at it, composite foreign keys `(x_id, user_id)` to its parents, unique keys starting with `user_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY` and its `<table>_owner` policy (copy a recent table's block), and its `<table>_not_for_admins` trigger (an admin account holds no data, #704).
- **Every invariant as a constraint**: a check, a foreign key with the right `ON DELETE`, a (partial) unique index, or a trigger when a check can't say it. A comment above each says the rule in one line.
- **Existing rows first**: fix the rows that break a new rule when the fix is certain; otherwise stop with a count: `RAISE EXCEPTION '… % rows', n` (never the rows themselves).
- A write path that changes a value a rule depends on clears what the new value forbids, in the same statement.

## 3. Specs

- One spec per constraint that inserts or updates a row breaking it and expects the refusal: `database/schema/constraints.spec.ts` or the feature's spec.
- `database/schema/owner.spec.ts` must pass (it fails on a private table without owner, policy or composite keys).
- Database specs use `asSpecOwner(tx)` (`asTableOwner` only to break a rule on purpose). A new route with a row id in its path: add it to `database/request-scope/owned-params.ts`; `app.isolation.spec.ts` covers every route.
- Postgres must be running (`docker compose up -d`); specs use the `_test` database and roll back.

## 4. Around it

- `pnpm db:demo` still runs on a fresh database, and the demo data covers what the new pages need (`pnpm db:demo --reset` on a throwaway DB).
- The seed stays idempotent (`pnpm db:seed` twice).
- Update `data-model.md` (table, diagram line) and the feature's `docs/domain/` file.
- The PR is labelled `à-valider` and waits for the owner (see the `capi-pr` skill). Say in the PR what the migration does to existing rows.

## Pitfalls

- The local dev role `user` is a superuser and bypasses RLS: to check isolation by hand, connect the API as `capi_app`.
- Never `timestamp` without time zone, never a migration that edits an already merged migration file.
