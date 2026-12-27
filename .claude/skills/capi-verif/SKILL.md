---
name: capi-verif
description: How to check a Capi change really works before calling it done, on a throwaway database with demo data, with phone and desktop screenshots and the owner's test steps. Use before saying a change is ready, before opening a pull request that changes the app, or when asked to run, screenshot or test Capi.
---

# Checking a change on Capi

Tests passing is not enough for a screen: the owner checks on his phone, so check what he will see first.

A change to the Expo app (`apps/mobile`): the `capi-appli` skill says how to look at it and test it; sections 2 to 4 below are the web app's. A change to a screen is checked in the three versions (the app, the web on a phone, the web on a computer) or says which issue carries the one left: [`three-versions.md`](../../../docs/domain/three-versions.md).

## 1. Tests of what changed

- Specs of the touched files only, while working: `cd apps/api && pnpm vitest run <file>`, `cd apps/web && pnpm vitest run <file>`. Postgres must run (`docker compose up -d`); API specs use the `_test` database.
- Before the PR: `pnpm lint` (it runs `pnpm arch:check`, the clean code ratchet of the `capi-propre` skill) and `pnpm check-types`. The whole `pnpm test` only for a wide change.
- After a failure, re-run only what failed while fixing.
- When it breaks: reproduce with one spec first. In a cloud session without Docker, Postgres runs with `sudo pg_ctlcluster 16 main start`. Rows of both demo users showing means the dev role bypassed row-level security (the `capi-pr` skill › Pitfalls).

## 2. Run the app on a throwaway database

Never on `finances` (the real data). Details: [`docs/runbooks/local-setup.md`](../../../docs/runbooks/local-setup.md#demo-data).

```bash
createdb finances_demo   # or inside the Postgres container
export DATABASE_URL=postgres://user:password@localhost:5432/finances_demo
pnpm db:migrate && pnpm db:demo --reset
PRICE_API_ENABLED=false pnpm --filter @capi/api dev    # port 4000
pnpm --filter @capi/web dev                             # port 3000
```

- Sign in as `usertest@finances.test` / `usertest` (a second user, `amitest@finances.test`, has data of its own).
- The dev role `user` is a superuser and bypasses row-level security: both users' rows show. To check isolation, connect the API as `capi_app`.
- Set `INSTALL_PROMPT=off` on the web process, or the install screen covers pages for iPhone user agents. `PORT` is read by the API too: set it on web only.
- In a cloud session, launch Playwright's Chromium from `/opt/pw-browsers/chromium` (`launchOptions.executablePath`, never committed).

## 3. Look at it

- Screenshots of every changed screen at **320, 390 and 1280px**, light and dark, through Playwright on the running app.
- Look at them yourself before showing them: overlaps, wrapped amounts, horizontal scroll, off-centre icons, text where an icon would do.
- The phone audit for a web change: `cd apps/web && pnpm exec playwright test -c playwright.mobile.config.ts` (or let CI's `mobile-layout` job run it on the PR). A new failure is fixed, never added to `mobile-layout.known.ts`.
- Visual work: save the screenshots under `/mnt/project-files/issue-<n>/` and attach them to the reply.

## 4. Hand it to the owner

- A PR that changes the app gets its preview `capi-pr-<n>.gbodin.cloud` (demo data, signed in): that is where he tests, from the « Aperçus » panel.
- With every preview or test link, give 2 to 5 numbered steps, the same as the PR's « À tester »: `Écran › action → ce qu'il doit voir`. Few words, nothing about the code.
- On his Mac (Remote Control): never change the branch of `~/workspace/finances`; use a worktree `~/workspace/finances-<pr>`, its own ports and its own `finances_demo_<pr>` database, and remove all three after the merge.

## 5. Say what was checked

In the PR's « How tested » and the reply: what ran, what passed, what was not checked and why. A failing test is reported with its output, never hidden.
