---
name: capi-design
description: How to design and build a Capi screen or component the owner will like, from mockups to the merged pull request. Use before any new page, redesign, component in @capi/ui, or visual change to apps/web, even a small one.
---

# Designing for Capi

The owner judges every screen on his phone, at a glance. He chooses the direction; Claude proposes and builds. The look is fixed: don't invent a new one.

A screen of the Expo app (`apps/mobile`): the `capi-appli` skill; what follows is the web app's. **Three versions** (the owner's rule, 2026-12-27): a design or a change is thought out and shown for the Expo app, the web on a phone and the web on a computer, kept aligned, no feature lost in one: [`three-versions.md`](../../../docs/domain/three-versions.md).

## Read first

1. [`DESIGN.md`](../../../DESIGN.md) at the repository root (tokens and do's and don'ts, #693).
2. [`docs/domain/web-conventions.md`](../../../docs/domain/web-conventions.md) and the file it points to for the part you touch: [`web-surfaces.md`](../../../docs/domain/web-surfaces.md) (the E look, its surfaces and utilities), [`web-shell.md`](../../../docs/domain/web-shell.md) (shell, page header, actions, settings), [`web-mobile-layout.md`](../../../docs/domain/web-mobile-layout.md) (amounts, dates, pickers, sheets, empty states, phone rules).
3. The existing component in `packages/ui/src/components/` or `apps/web/src/components/` before writing a new one.

## The owner's taste, in short

- Few words. Icons, colours and one figure say it; a sentence goes in the detail sheet a tap away. Text-heavy cards are rejected.
- No dividers or border lines: space and soft shadows (`*-surface` utilities). Glass (blur) only for what floats: the tab bar, sheets, menus.
- One column on every screen, never two columns of cards or accounts on a computer.
- A phone row: name, amount, a bar, at most one short line. No « N mois manquants » sentences, no ⋯ menus: show the state graphically, the action inline.
- Production shows only « Capi »: no environment marker there.
- Charts only when they read in one second.

## Method

1. **Propose before building.** For a new screen or a visible change, make 2 or 3 distinct directions with the real components and demo data, screenshot each on a phone (390px) and a computer (1280px), save them under `/mnt/project-files/issue-<n>/propositions/`, and ask with one decision card (labels « A · Nom court », one line each, your pick recommended). Keep building the recommended one while he decides. A pure bug fix or a change inside a chosen direction needs no card.
2. **Build in the library.** A primitive or variant goes in `packages/ui` with its story in `apps/ui-docs`; an app-specific composite in `apps/web/src/components/`. Reuse the surface utilities and tokens of `packages/ui/src/globals.css` (`card-surface`, `field-fill`, `key-primary`…; `glass-panel` / `glass-lens` only for what floats); never a hand-set colour, border or ad hoc shadow.
3. **Phone rules** (the 22px root: `rem` ≈ 1.4× the usual, breakpoints in 16px units): touch targets ≥ 44px (`touch-hitbox`), no horizontal scroll at 320px, amounts never break, form fonts ≥ 16px, cards in a row keep their own height.
4. **Centre to the pixel** (#563): a label in a control uses `cap-trim`, a count or an icon is centred on its ink, a count disc uses `useWholePixel`. He sees 0.5px; check Storybook « Foundations / Alignement ».
5. **Light and dark**, both checked.
6. **Check it** with the `capi-verif` skill (screenshots at 320, 390 and 1280, the phone audit), then open the PR with the `capi-pr` skill: it is labelled `visuel` and waits for his test on the preview.
7. **Prototypes** written only to choose (#351) live in `apps/ui-docs/src/prototypes/` until he chooses; the PR that builds the choice deletes them and keeps the screenshots in the PR.

## Skills for taste

Third-party design skills sit beside this one ([`THIRD_PARTY.md`](../THIRD_PARTY.md)). Call them for their eye, never for a new look: `DESIGN.md` and his choices win wherever they disagree (Impeccable, for one, dislikes the tinted icon tiles he chose).

- **Before showing directions**: `impeccable` `critique` on each one, and fix what it ranks first; `bolder`, `quieter`, `distill` or `colorize` to make two directions really differ.
- **Before the PR**: `impeccable` `polish` on the screen; `break-ui` with long names and huge amounts.
- **Motion, sheets, gestures**: `apple-design` and `gestures` (springs, finger tracking, interruptible sheets), `animate` for a new animation, `review-animations` on the diff.
- **Feeling installed on the phone**: `mobile-native` (tap highlight, 100vh, zooming inputs, safe areas).
- **After his correction**: `learn-taste` to turn it into a rule in `DESIGN.md`.

## After his choice

Record a lasting choice where the next thread will find it: the rule in the `docs/domain/web-*.md` file and in `DESIGN.md`, not in a code comment.
