# Runbook — workflow conventions

Branches, commits, pull requests, auto-merge, routines, releases, issues and the database rule, as `CLAUDE.md` stated them before #692. The method is the `capi-pr` skill ([`.claude/skills/capi-pr/SKILL.md`](../../.claude/skills/capi-pr/SKILL.md)); milestones: [GitHub](https://github.com/GregoireBDN/capi/milestones), the list below is as of #692.

## In short

Moved word for word from `CLAUDE.md` by #692, which keeps each rule in a line or two and links here.

- **GitHub Flow**: `main` is always deployable. Never commit or push directly to `main`. The repository is public; the `main` ruleset enforces it: changes only through a squash-merged PR, with the four required checks green (`lint · types · test · build`, `dependency audit`, `SAST (Semgrep)`, `secrets (gitleaks)`), no force-push or deletion, no bypass. A second ruleset lets only admins create, move or delete `v*` tags. Secret scanning and push protection are on.
- One short-lived branch per issue, named `feat/<issue>-<slug>`, `fix/<issue>-<slug>`, `chore/<issue>-<slug>` or `docs/<issue>-<slug>` (e.g. `feat/12-cic-csv-parser`).
- **Skills** (#691): the methods live in `.claude/skills/` (`capi-design` before any screen, `capi-pr` for commits and PRs, `capi-migration` for any schema change, `capi-verif` before calling a change done); the rules stay here and in `docs/`.
- **Conventional commits in English**, scoped by app or package when relevant: `feat(api): ...`, `fix(web): ...`, `docs: ...`, `chore(ci): ...`.
- PR descriptions follow `.github/pull_request_template.md` and contain `Closes #<issue>`.
- CI (lint, types, tests, build) must be green before merging. Merge with **squash merge**.
- **Auto-merge** (#600, [details](morning-routine.md#auto-merge)): `pr-labels.yml` labels a PR `visuel` (web, phone app, UI) or `à-valider` (migrations, auth, workflows, deploy, compose). A session that opens a PR with neither label enables auto-merge (squash) with its own GitHub access, never `GITHUB_TOKEN`; a labelled PR waits for the owner. **Every PR that changes the app says how to test it** in its « À tester » section (2 to 5 numbered steps `Écran › action → ce qu'il doit voir`, optional leading `` `/path` ``): the previews panel shows them on « 🧪 Tester » (#644). It also names itself in French in its « Aperçu » section (a short title line, then one sentence), shown on its preview card instead of the English title.
- **Morning routine** (#601, [`docs/runbooks/morning-routine.md`](morning-routine.md)) and the other routines ([`docs/runbooks/routines.md`](routines.md)): every ready issue (no open GitHub « blocked by » issue, not an epic, `à-toi`, `proposition` or `pas-maintenant`; computed, never set by hand) is started one thread each, up to 6 at once (3 visual), one migration at a time, at 6:00, 12:00, 18:00 and whenever an issue closes; a thread decides alone how to build its ticket and asks the owner by decision card only for a visual direction, a `visuel` or `à-valider` PR, a change of scope or anything irreversible. Follow-up work becomes a new issue (with its « blocked by » link if it waits for one).
- **Security checks** ([`SECURITY.md`](../../SECURITY.md#in-short)): `security.yml` (audit, Semgrep, gitleaks) and `container-scan.yml` (Trivy); least-privilege `permissions:`, actions pinned by SHA; pnpm's supply-chain settings are never lowered (an exception is an exact `name@version` with a reason); an accepted finding needs a `fix` issue and an allow-list entry. Re-run the manual audit (`docs/security/`) when auth, the proxy or the deployment changes.
- **Releases** ([`docs/runbooks/deploy.md`](deploy.md#in-short)) are git tags `vX.Y.Z` on `main` ([version rule](deploy.md#version-numbers)), created by the owner or by `/capi-release` after his « Oui » (#906): `release.yml` scans and pushes the images, then deploys once the owner approves `production` (automatic rollback; re-run with an existing tag to roll back).
- **Staging** (#421, [`docs/runbooks/staging.md`](staging.md#in-short)): every push to `main` deploys `capi-staging` (demo data only, yellow on screen) with no manual step; a failed staging deploy never touches production.
- **Pull request previews** (#599, [`docs/runbooks/previews.md`](previews.md#in-short)): every push to a PR that changes the app is served at `capi-pr-<n>.gbodin.cloud` (tailnet, demo data only, signed in to the demo account): test a PR there, from the phone.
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
