---
name: capi-pr
description: Branches, commits and pull requests on Capi, from the first commit to the merge. Use when committing, opening or updating a pull request, writing its « Aperçu » and « À tester » sections, or deciding whether it auto-merges or waits for the owner.
---

# Commits and pull requests on Capi

The rules are in [`CLAUDE.md`](../../../CLAUDE.md) › Workflow conventions, in full in [`docs/runbooks/workflow.md`](../../../docs/runbooks/workflow.md), and [`docs/runbooks/morning-routine.md`](../../../docs/runbooks/morning-routine.md#auto-merge). This is the method.

## 1. Branch

- One short-lived branch per issue: `feat/<issue>-<slug>`, `fix/…`, `chore/…`, `docs/…`. A cloud session that was given a branch name uses that one.
- Never commit to `main`. Merge `main` into the branch to catch up (no rebase or force-push on a pushed branch).

## 2. Commits

- Look at `git status` and the diff first; stage only what belongs to the change. Unrelated changes become separate commits.
- Conventional commits in English, scoped by app or package: `feat(api): …`, `fix(web): …`, `chore(ci): …`, `docs: …`, `refactor(mcp): …`, `test(api): …`. Say what changes for the owner, not how.
- Keep the attribution trailers the session asks for. Never put an issue number you are not sure of.
- The pre-commit hook runs ESLint and Prettier: fix what it reports, never `--no-verify`.

## 3. Before opening the pull request

- Run what the change touches: `pnpm lint`, `pnpm check-types`, and the specs of the touched files (`pnpm vitest run <file>` in the app). Run the whole suite only when the change is wide.
- `pnpm arch:check` green (in `pnpm lint`): no figure of the ratchet goes up; one that went down is lowered in `arch-baseline.json` by `pnpm arch:check --update` in this PR (the `capi-propre` skill).
- API DTO or controller changed: `pnpm generate` and commit the regenerated client.
- A screen changed: the three versions (Expo app, web on a phone, web on a computer) were looked at, and « How tested » says so or names the issue that carries the one left ([`three-versions.md`](../../../docs/domain/three-versions.md)).
- A rule or a feature changed: update its `docs/domain/` file in the same PR (not `CLAUDE.md`, which keeps one line and a link). What is stored, kept or sent out changed: `docs/gdpr/` and the `/confidentialite` page too. A skill or a budget changed: `pnpm ai:inventory`.

## 4. The pull request

Follow [`.github/pull_request_template.md`](../../../.github/pull_request_template.md), every heading kept:

- **Summary**: what and why in two or three sentences, then `Closes #<issue>`.
- **Aperçu** (every PR that changes the app): line 1 a French title ≤ 80 characters, line 2 one French sentence on what changes for the owner. The previews panel shows it instead of the English title.
- **À tester** (every PR that changes the app): 2 to 5 numbered French steps, each `Écran › action → ce qu'il doit voir`, optionally starting with the page path in backticks:
  ``1. `/comptes` Comptes › regarde la liste → chaque compte tient sur une ligne``
- **How tested**: commands run, screenshots for UI (see the `capi-verif` skill).
- Docs, MCP-only and CI PRs delete Aperçu and À tester.

## 5. Merge path

1. Wait a few seconds for `pr-labels.yml` to label the PR.
2. **No label**: enable auto-merge (squash) with the session's own GitHub access, never `GITHUB_TOKEN`. The four required checks gate it.
3. **`visuel`** (web, UI, Storybook): the owner tests it on the phone from the preview `capi-pr-<n>.gbodin.cloud`. Ask with a decision card « Fusionner · Corriger », with the preview link and the « À tester » steps.
4. **`à-valider`** (migrations, auth, workflows, deploy, compose): the owner reads it. Same card, saying what to read.
5. Follow the checks. A red check is fixed on the branch; a flaky one is reported, never skipped or disabled. A cloud session cannot re-run a job (403): merge `main` into the branch, or ask the owner. Known causes: `pnpm lint` fails on a stale `docs/ai/README.md` (`pnpm ai:inventory`) or CLAUDE.md over budget; API specs « timed out » when web tests run beside them (#877); `mobile-layout` is a real phone-layout failure, never added to the known list.
6. When it merges: remove `en-cours` from the issue, and add `prêt` to the issues it was blocking if it was their last open blocker (`issues/<n>/dependencies/blocking`).

## Main moved

Many threads run at once. Merge `main` into the branch; on a conflict in a generated file, take `main`'s and regenerate, never merge it by hand: `routeTree.gen.ts` (web build or dev), the OpenAPI client (`pnpm generate`), `docs/ai/README.md` (`pnpm ai:inventory`), DESIGN.md tokens (`node scripts/design-md.mjs --write`). A migration number taken meanwhile: the `capi-migration` skill, step 0.

## After the merge

- Prototype stories of the PR's issue are gone from `apps/ui-docs/src/prototypes/` (the `capi-design` skill; an abandoned thread deletes its own too).
- On the owner's Mac: the PR's worktree, ports and `finances_demo_<pr>` database removed (the `capi-verif` skill).
- Scratch files of the thread removed from `/mnt/project-files/` (keep what the owner was given).
- The issue's project-memory note cut to what a later thread needs, or deleted.

## Dependabot

One PR at a time: update its branch, wait for the four checks, squash. Read every `package.json` in the diff: it can move other apps' dependencies (vite, vitest under Storybook) and forget root `pnpm.overrides` pins. No release while a series is half merged.

## Server

What needs the server, Caddy, backups or Tailscale belongs to the separate « Serveur gbodin.cloud » project and its `infra` repository, never this one: write what it must do in `/mnt/project-files/<topic>/pour-projet-serveur.md`, link it in the PR and the reply, and keep the Capi side working without it.

## Pitfalls

- Files under `.github/workflows/` cannot be pushed from a cloud session: hand the owner the file or patch.
- Never create a `v*` tag from a PR thread: releases go through `/capi-release` and the owner's « Oui » (#906).
- No real financial data in the PR body, screenshots or commits.
