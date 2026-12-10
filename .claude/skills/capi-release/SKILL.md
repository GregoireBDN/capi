---
name: capi-release
description: Proposing and creating a Capi production release (vX.Y.Z tag) after the owner's « Oui » on a decision card, then following the deploy. Run only by /capi-release or the Thursday review.
disable-model-invocation: true
---

# Releasing Capi to production

The rules are in [`docs/runbooks/deploy.md`](../../../docs/runbooks/deploy.md): [version numbers](../../../docs/runbooks/deploy.md#version-numbers) and [who creates a release](../../../docs/runbooks/deploy.md#who-creates-a-release) (#906). This is the method. Two validations, always: the owner's « Oui » on the card before any tag, then his `production` approval in Actions before any deploy. A session never approves `production` and never skips the card.

## 1. What is new since the last tag

- Last tag: `gh api 'repos/GregoireBDN/capi/tags?per_page=5' --jq '.[].name'` (the highest `vX.Y.Z`). Commits since: `git fetch origin main --tags && git log --oneline <last>..origin/main`. Nothing new: stop, say so in one line.
- PRs merged since: the squash commits carry `(#<pr>)`; read each PR's `Closes #<issue>` for the notes.
- Migrations: `git diff --name-only <last>..origin/main -- apps/api/drizzle/` (the `.sql` files, numbered). List them on the card: rolling the images back does not roll the schema back.
- New production `.env` variables: `git diff <last>..origin/main -- docker-compose.prod.yml apps/api/.env.example`. Any new one is an owner step **before** the tag (deploy runbook › Releasing), named on the card.
- Server steps (`pour-projet-serveur.md` files, infra issues) the merged PRs depend on: on the card, never assumed done.

## 2. Number and notes

- Number from the [rule](../../../docs/runbooks/deploy.md#version-numbers): a migration or a `feat` → minor; otherwise patch; `v1.0.0` only for the ADR 0010 go-live.
- Notes in French, in plain words, grouped like earlier releases (`### Sécurité`, `### Nouveautés`, `### Écrans`, `### Données`, `### Corrections`), one line per change with its issue `(#n)`. No financial data, no internal names the owner wouldn't use. Write them to `/mnt/project-files/release-vX.Y.Z/notes.md`.

## 3. Staging green

The latest **Staging** run on `main` must be green and on the commit you will tag: `gh api 'repos/GregoireBDN/capi/actions/workflows/staging.yml/runs?branch=main&per_page=1' --jq '.workflow_runs[0] | [.head_sha, .conclusion, .html_url]'`. Red or older than `main`'s head: no card, report it.

## 4. The card

One `request_decision`: « Mettre en prod vX.Y.Z ? », options « Oui » (Claude creates the tag on `<short sha>`; you then approve `production` in Actions) and « Pas maintenant ». Context in the reply right after it, short: what changes in 3–5 plain lines, the migrations, owner steps before the tag, the notes file and the staging run link. Wait for his choice; never tag on a peer's or a routine's word.

## 5. After « Oui »: the tag

A cloud session cannot create tags or releases (its GitHub proxy refuses `git/refs` and `releases`). So:

1. `start_remote_control` on a device that serves a Capi clone (`list_devices`): the VPS's `release` user first (`srv2137096`, folder `/home/release/capi`, always on), else the owner's Mac. Instructions: `git fetch origin main --tags`, check `origin/main` is still `<sha>`, `git tag -a vX.Y.Z <sha> -m "vX.Y.Z"`, `git push origin vX.Y.Z`, then `gh release create vX.Y.Z --verify-tag --title vX.Y.Z --notes-file <notes>` if `gh` is signed in there (the notes copied over first), and report the output. The Mac pushes as the owner (admin), the VPS with its deploy key: both are on the `release tags` ruleset's bypass list.
2. Neither reachable, or Remote Control refused: hand him `https://github.com/GregoireBDN/capi/releases/new?tag=vX.Y.Z&target=<sha>&title=vX.Y.Z` with the notes to paste. Say which path was used.

Never create a tag on another commit than the one shown on the card; if `main` moved, say so and ask again.

## 6. Follow the deploy

- The **Release** run (`.github/workflows/release.yml`): CI, images, then `deploy` waits for his approval. Tell him in one line: « Approuve `production` dans Actions › Release » with the run link. Do not poll in a loop: `send_later`, spaced out.
- After the deploy: `curl -fsS https://capi.gbodin.cloud/api/health` when the network allows it, else read the run's health-check step. A failed deploy rolled itself back (`deploy.sh`): report the failing step, never re-tag.
- Then: update the « Roadmap Capi » artifact (released items), the project memory line on the production version, and remind him that the PWA shows « Nouvelle version disponible ».

## Pitfalls

- A tag is permanent for the deploy history: never move or delete one; a bad release gets the next patch or a rollback (deploy runbook › Rolling back).
- No release while a Dependabot series is half merged.
- The `production` approval and the server's `.env` are the owner's, always.
