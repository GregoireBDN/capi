---
name: capi-appli
description: How to build, look at and test a screen of Capi's Expo phone app (apps/mobile), from the shared rules to the iPhone screenshots. Use before any change to apps/mobile, a new screen, panel or component of the app, or a Maestro flow.
paths:
  - apps/mobile/**
---

# A screen of the phone app

Rules: [`CLAUDE.md`](../../../CLAUDE.md) and [ADR 0015](../../../docs/adr/0015-expo-app.md); details in [`docs/domain/mobile/`](../../../docs/domain/mobile-app.md), one file per screen. This is the method. `capi-design` and `capi-verif` describe the web app: Storybook, Playwright widths and `@capi/ui` do not apply here.

## 1. Read first

- [`conventions.md`](../../../docs/domain/mobile/conventions.md) (folders, navigation, conventions, components) and the file of the screen you touch, from the [index](../../../docs/domain/mobile-app.md). Update that file in the same PR; a new screen gets its own file and its line in the index.
- [`DESIGN.md`](../../../DESIGN.md): the app's tokens are generated from it (`node scripts/mobile-tokens.mjs --write`).

## 2. Build

- **Three versions** (the owner's rule, 2026-12-27): a change to an app screen is also looked at in the web on a phone and the web on a computer, kept aligned, no feature lost in one; what is not done in this PR gets its issue before the merge: [`three-versions.md`](../../../docs/domain/three-versions.md).
- **One design choice for both** (the owner's rule, 2026-12-23): a screen copies the web phone page, and a web panel redone with its Expo screen gets one decision card for the two. New mockups only when the native version changes something visible.
- **A rule the web already has moves to `@capi/shared`**, never copied (#1329): [how](../../../docs/architecture/codebase.md#shared-rules-1329).
- **A panel** is its page in `src/app/`, starting with `Sheet`, and one line in `PANELS` at its alphabetical place; a page inside a panel is a `PanelPages` page: [Components](../../../docs/domain/mobile/conventions.md#components).
- **A component**: look in the table and the gallery first; a new one gets its example in `src/gallery/`: [Gallery](../../../docs/domain/mobile/conventions.md#gallery).
- Colours from `useTheme()`, text in `T`, taps in `Press`, haptics through `haptic`, data through `lib/queries.ts`: [Conventions](../../../docs/domain/mobile/conventions.md#conventions).
- No dependency on `@capi/ui`, no package bumped alone: [Versions](../../../docs/domain/mobile/conventions.md#versions).

## 3. Look at it from a cloud session

- `pnpm --filter @capi/mobile exec expo export -p web`, served on an origin that forwards `/api` to an API on a throwaway database with demo data (`capi-verif` § 2): [Running it](../../../docs/domain/mobile/conventions.md#running-it). Screenshot at 390px, light and dark.
- A browser build does not show everything: a panel that forgot `Sheet` and a guard without `redirectTo` look right there and break on an iPhone. Say so in « How tested ».
- The gallery needs no server (`EXPO_PUBLIC_GALLERY=1`, `/galerie/<part>`).

## 4. Tests and screenshots

- `pnpm --filter @capi/mobile test` for the plain logic, then `pnpm lint` and `pnpm check-types`: [Tests](../../../docs/domain/mobile/tests.md#tests).
- A screen that must be seen on an iPhone before the merge, or a flow added or changed: put the label `captures` on the PR. The flow rules: [Adding a screen to the screenshots](../../../docs/domain/mobile/tests.md#adding-a-screen-to-the-screenshots).
- A cloud session reads the pictures from the run's log with `apps/mobile/e2e/read-captures.mjs`.

## 5. The pull request

- The `capi-pr` skill, with the French « Aperçu » and « À tester ». The PR gets `visuel` and its own Expo Go QR code, on its own preview: [mobile previews](../../../docs/runbooks/mobile-previews.md). Give the owner the QR code with the steps. **It waits for his OK like any `visuel` PR** (decision card « Fusionner · Corriger », the `capi-pr` skill § 5): merging app PRs once green was for the weeks the app was being built, and he ended it on 2026-12-27.
- No PR waits for the « iPhone screenshots » check: they run on `main` after the merge, and a failure there opens an issue `captures`.
