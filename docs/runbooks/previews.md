# Runbook — pull request previews

Every open pull request that changes the app gets its own copy of Capi on the server (#599), at `https://capi-pr-<number>.gbodin.cloud`, reachable from the tailnet only, with **demo data only**. A pull request is tested from the phone, with the computer off.

## In short

- The engine, its panel and the server's setup are in [GregoireBDN/apercus](https://github.com/GregoireBDN/apercus), shared with the other projects since 2026-12-23. How it works, how to operate it and how to go back are in its README.
- Every push builds the images (`preview.yml`, never for a fork) and comments the address; the server pulls them when the owner opens the preview. A preview runs only while he uses it: « Ouvrir » on the panel wakes it, and it sleeps again two hours after the last opening, its data kept until the pull request closes. At most 6 run at once for all projects.
- [`apercus.gbodin.cloud`](https://apercus.gbodin.cloud) › Capi lists them: open, « 🧪 Tester », « ✓ Fusionner », « ✎ Corriger », and the settings. `gbodin.cloud` lists the running `visuel` ones.

## What is Capi's

| Where                                  | What                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `docker-compose.preview.yml`           | the override of `docker-compose.prod.yml`: demo database, no email, no outbound call, own network |
| `.github/workflows/preview.yml`        | which changes get a preview, and the two images; calls apercus' workflow, pinned to a commit      |
| `apps/api/src/auth/demo-sign-in.ts`    | the demo sign-in: `DEMO_AUTO_SIGN_IN` and the `_staging` database only, otherwise 404             |
| apercus › `projects/capi.conf`, `.env` | the image names, the migrate, seed and demo commands, the names a preview never answers to        |

- **A change to the compose files** reaches the previews once merged: the server reads them from `main`, never from a pull request.
- **A change to the database's name, the demo commands or a required variable** also needs its change in apercus' `projects/capi.*`, merged first.
- **Demo account**: `usertest@finances.test` / `usertest`, as on staging. The sign-in page signs in by itself, except right after « Se déconnecter » in the same tab.
- **Database**: `finances_preview_staging`, a `_staging` name: the only kind the demo seed accepts with the production images.

## The pull request's text (#644)

The panel reads two sections of the pull request's body: « ## Aperçu » (line 1: the card's name, then its summary) and « ## À tester » (numbered steps: a path in backticks opens on the preview, what to see comes after « → »). Who writes them: every session that opens a pull request changing the app ([template](../../.github/pull_request_template.md)).

## Merge or ask a fix from the panel (#630)

« ✓ Fusionner » shows for a pull request labelled `visuel` or `à-valider` whose latest commit is the one running. It goes through only from a device of the owner (`tailscale whois`), for the tested commit only; the four required checks still gate it. The token is on the server alone, covers this repository's pull requests and contents, and expires after a year (the panel says so a month ahead). « ✎ Corriger » opens the Claude thread named in the pull request's body.

## Why a preview never uses production data

A preview runs a pull request's code before anyone has read it: its migrations would run on the real database (no undo), and any bug or bad line could read, change or send away the real finances. The previews also have the demo account's public password and an automatic sign-in. So nothing in the panel can name a database, a secret, an address or a variable outside its allow-list, and a preview joins the `previews` network only, never production's `proxy` (#923).

## What stays open (accepted for now)

- **Who reaches the panel**: anyone on the tailnet, like the previews and staging; it can switch a preview's demo sign-in or reset its demo data. A friend the server is shared with must get 403 from Caddy ([friends' access](friends-access.md#in-short), #550). A merge is the exception: the owner's tailnet login only.
- **The merge token** is a secret on the server: if `deploy` is compromised, it can merge pull requests once their checks pass, not push to `main` or change settings. Rotate it yearly, or at once if in doubt.
- **apercus' `main` deploys itself** to the server: it is protected by the same rules as this repository's.
- **Pull request titles** are shown on the portal and the panel: the repository is public.
