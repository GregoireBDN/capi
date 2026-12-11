# Runbook — pull request previews

Every open pull request that changes the app gets its own copy of Capi on the server (#599), at `https://capi-pr-<number>.gbodin.cloud`, reachable from the tailnet only, with **demo data only**. It replaces the test servers that ran on the owner's Mac: a pull request is tested from the phone, with the computer off.

## In short

Moved word for word from `CLAUDE.md` by #626, which keeps a one-line summary of each and links here.

- **Pull request previews** (#599, [`docs/runbooks/previews.md`]()): every push to a pull request that changes the app builds its images (`preview.yml`, never for a fork) and comments the address `capi-pr-<n>.gbodin.cloud` (tailnet, demo data only); the server pulls them by itself every 30 seconds (`deploy/preview.sh`, main's copy, at most 3 previews). Test a pull request there, from the phone, instead of a server on the owner's Mac. `gbodin.cloud` lists the running `visuel` ones (they take the slots first); `capi-previews.gbodin.cloud` switches a preview's look, demo sign-in and demo data through an allow-list (#608), merges a pull request waiting for the owner or opens its Claude thread to ask a fix (#630, owner's devices only, the tested commit only), shows the pull request's « À tester » steps on « 🧪 Tester » (#644), and a preview signs in the demo account by itself (`auth/demo-sign-in.ts`: `DEMO_AUTO_SIGN_IN` and the `_staging` database only, never production data).

## How it works

```text
push to a pull request (a branch of this repository, never a fork)
  └─ .github/workflows/preview.yml
       ├─ images    build, Trivy, push ghcr.io/gregoirebdn/capi-{api,web}:pr-<n>-<short commit>
       └─ comment   the preview's address on the pull request (one comment, updated)

on the server, 30 s after the previous run (systemd timer capi-previews, user deploy)
  └─ /srv/capi-previews/preview.sh sync
       ├─ read the open pull requests (GitHub's public API, no token, ETags)
       ├─ for those without images yet, read the Preview workflow's runs: building or failed
       ├─ keep at most 3: this repository's, updated in the last 7 days, most recent first
       ├─ remove the other previews (stack and volume)
       └─ deploy a kept pull request whose new images are in GHCR:
            pull, migrate, seed, demo data (--if-empty), up -d, health check
```

**Pull, not push.** No workflow has a key to the server, and nothing a pull request contains decides what runs there: `preview.sh` and the compose files on the server are main's, installed by the staging deploy (`staging.yml`, step « Install the preview tooling »). A pull request only brings images, which run as the same hardened containers as production (read-only, no capabilities, memory-capped) with demo data. A pull request that changes `preview.sh` or `docker-compose.preview.yml` takes effect after its merge.

Each preview is the compose project `capi-pr-<n>` in `/srv/capi-previews/pr-<n>`: `docker-compose.prod.yml` with the override [`docker-compose.preview.yml`](../../docker-compose.preview.yml), and an `.env` written by the script on first deploy (its own `POSTGRES_PASSWORD` and `JWT_SECRET`, `APP_URL`, `DB_VOLUME=capi-pr-<n>_db_data`, `APP_MEM_LIMIT=384m`). Like staging: database `finances_preview_staging` (a `_staging` name, the only kind the demo seed accepts with the production images), no email, no remote MCP, no price or chain API, the hatched violet « Dév » look, and `web` aliased `capi-pr-<n>-web` on the previews' own network, never on `proxy` (#923). Before any pull, each preview's configuration, and the settings panel's before it starts, goes through the compose policy (#918, `deploy/check-compose-policy.sh`, as in the [deploy runbook](deploy.md#how-it-works)): the panel may bind only its own `server.mjs` and `panel.css` and the `public` and `requests` folders; a refused preview is stopped and logged. Caddy (infra repo) routes `capi-pr-<n>.gbodin.cloud` there; a preview that is not running answers 502.

**Own network (#923)**: a preview runs a pull request's code before anyone read it, so its `web` and the panel join only `previews` (external, created on the server, name in `PREVIEW_NETWORK`, written to each preview's `.env` by the script), never `proxy`, where production's `capi-web` and `capi-mcp` and the server's other apps sit. Only Caddy (and the portal's Homepage, for the index) joins both. `preview.sh` refuses, before any pull, a preview whose configuration declares `proxy` (`PREVIEW_SHARED_NETWORK`) or answers as production or staging (`FORBIDDEN_ALIASES`). Previews still see each other on `previews`: demo data only.

- **A new commit**: deployed on the first run after its images are pushed (about 2 minutes after the comment); the data is kept, migrations run on it. Until then the previous commit keeps running.
- **A failed deploy**: the preview is stopped (data kept), the failure is written to `pr-<n>/.failed` and that commit is not tried again; the next commit is.
- **Closed, merged, or idle for 7 days**: removed with its volume on the next run (within a minute of the merge, whoever merged it). A database volume left without its preview directory (a removal that failed halfway) is removed too. Above 3 open previews, the least recently updated one goes.
- **Demo account**: `usertest@finances.test` / `usertest`, as on staging.
- **States on the panel** (a pill on each card, the index's `state`): `building` (images, ~6 min from the workflow run's start), `build-failed`, `starting` (being deployed), `up` (`updating` while a newer commit builds), `failed` (its deploy) and `removing` (its pull request is closed). Only an `up` preview can be opened or set; the page refreshes itself while one is on its way.
- **Next update** (#663): a thin line under the title bar fills up until the server's next check (its seconds in its label); the page refreshes itself just after it. A sync writes its end time (`checkedAt`) and the timer's pause (`checkEvery`, `PREVIEW_SYNC_EVERY`, 30 s, set it with the timer's `OnUnitInactiveSec`) in the index; the panel adds the timer's random delay (5 s). Past that the line moves back and forth (a sync is on, deploys included; the page refreshes every 10 s); with no sync for 10 minutes it turns orange and « ⏱ N min » shows beside the title (GitHub unreachable, the timer stopped): look at `journalctl -u capi-previews`. The line is CSS only (the panel has no script): its start and length comes from `/next.css?s=<left>&of=<interval>`, a stylesheet of the panel's own origin, numbers only.
- **GitHub's limit**: without a token the API allows 60 requests an hour. Every request is conditional (`If-None-Match`, answers and ETags in `.cache/`): an unchanged answer (304) does not count, so a run every 30 seconds costs only the changes. The workflow runs are asked only while an open pull request waits for its images. A refused request changes nothing, as before.

**Images on the server** (infra #34): every run removes the preview images (`pr-<n>-<commit>` tags of `capi-api` and `capi-web`, the script's `IMAGES`) that no preview runs any more: a closed preview's, a commit replaced by a newer one, a failed deploy's. Staging (`sha-…`) and production (`v…`) tags are never touched, and an image a container still uses is kept and tried again on the next run. The 374 images left before this change go on the first run after the merge. In GHCR the images stay under their `pr-…` tags; clean them up from the package settings when they pile up.

## The list, the settings and the demo sign-in (#608)

```text
gbodin.cloud (portal)            « À tester »: the running previews labelled `visuel`, one tap each
  └─ ⚙ capi-previews.gbodin.cloud  settings panel: one card per preview
        look      Staging (yellow) | Production      web's APP_ENVIRONMENT
        🔑        demo sign-in on | off              api's DEMO_AUTO_SIGN_IN
        ↺         fresh demo data                    seed-demo --reset
```

- **Order**: pull requests labelled `visuel` take the 3 slots first, then the most recently updated.
- **Index**: every run of `preview.sh` writes `/srv/capi-previews/public/index.json` (number, title, labels, state, address, settings). The panel serves it at `/index.json`; the portal's Homepage reads it there, on the `previews` network (#923).
- **Panel** (`deploy/preview-panel/`): a Node script with no dependency, in a read-only container running as `deploy`'s uid with no capability, **no Docker socket, no secret, no database**. It shows the index and writes what the owner asks to `requests/pr-<n>.json`, nothing else: plain HTML forms, no script in the page, a strict CSP, and a post is refused unless its `Origin` is the panel's own (a page elsewhere in the browser can't change a preview). `preview.sh sync` keeps it running and restarts it when the staging deploy installs new files.
- **On the home screen**: the panel is its own little app, « Aperçus », with its own icon (`deploy/preview-panel/icon.svg`, violet stacked screens and a green tick, distinct from Capi's), served as `/apple-touch-icon.png` (180 px, inlined in `server.mjs` so the panel stays three files) with `/manifest.webmanifest`. On the iPhone: Safari › Partager › Sur l'écran d'accueil. It opens full screen. The name can be changed with `PANEL_APP_NAME`.
- **Applying**: the `capi-previews-apply.path` unit starts `preview.sh apply` (as `deploy`) when a request is written. It reads each request through an **allow-list** (`look` ∈ `PREVIEW_LOOKS`; `autoSignIn` a boolean; `reset` a short id): anything else is dropped and counted in the journal, never copied. A changed look or sign-in rewrites those two lines of the preview's `.env`, copies main's compose files into the preview's folder again (as a deploy does) and recreates `api` and `web`; `DEMO_AUTO_SIGN_IN` is set on `api`, which reads it (it once sat under `migrate`, where the switch changed nothing); a new reset id runs `seed-demo.js --reset` once. Within a few seconds; at the latest on the next `sync`.
- **Demo sign-in**: `POST /api/auth/demo-sign-in` signs in `usertest@finances.test` only when `DEMO_AUTO_SIGN_IN=true` **and** the database is the `_staging` one named by `DEMO_STAGING_DATABASE` (`apps/api/src/auth/demo-sign-in.ts`), otherwise 404. Only the preview override sets the variable, on by default. The sign-in page then signs in by itself, except right after « Se déconnecter » in the same tab (a « Compte démo » button then waits for a tap).

## How to test (#644)

```text
PR body                                  panel card                 /tester/<n>
## À tester                              🧪 Comment tester · 2 ›     ① Comptes › regarde la liste  ↗
1. `/comptes` Comptes › regarde la liste                               ✓ chaque compte tient…
   → chaque compte tient sur une ligne                              ② …
2. Touche « Livret A » → le solde s'affiche                         [Ouvrir l'aperçu] [✓ Fusionner]
```

- **Read by `preview.sh`** with the pull request list (no extra call): the list items of the section headed `PREVIEW_TEST_HEADING` (`À tester`, Capi's settings block), up to the next heading; comments and HTML dropped, plain text only, at most 8 steps of 200 characters. A leading path in backticks (`` `/comptes` ``) is kept apart when it matches `/[A-Za-z0-9/_.~?=&%-]*` and opened on the preview (↗). The index gives each preview its `steps`; the panel checks them again.
- **The panel**: a card with steps gets « 🧪 Comment tester · N étapes »; `/tester/<n>` shows them big and numbered, what to see after « → » in green, « Ouvrir l'aperçu », and « ✓ Fusionner » (the card's confirmation) when the pull request waits for review. No steps, no link.
- **Who writes them**: every session that opens a pull request changing the app (template, `CLAUDE.md`).

## The card: French name, order, looks

```text
PR body                       card
## Aperçu                    Abonnements groupés par mois          ✓
Abonnements groupés par mois  Les renouvellements sont rangés…
Les renouvellements sont      #672
rangés par mois…              [ Ouvrir ↗ ] [ 🧪 Tester · 3 ]
                              [ ✓ Fusionner ] [ ✎ Corriger ]
                              › ⚙️ Réglages        [Staging] [🔑]
```

- **Its name**: `preview.sh` reads the body's section headed `PREVIEW_SUMMARY_HEADING` (`Aperçu`): its first line is the card's `title` (80 characters), the lines after it its `summary` (200), plain text. With no section, the pull request's title without its conventional commit type (`feat(web): `). The gbodin.cloud portal shows the same `title`. The backlog and the pull request stay in English.
- **The page**: every preview, `visuel` first; no « Tous » filter and no way back to the portal (the panel is its own home-screen app).
- **Its order**: « Ouvrir » and « 🧪 Tester » (full width) first, « ✓ Fusionner » / « ✎ Corriger » side by side on every running card (Fusionner greyed out, its label the merge's state if any, unless the pull request waits for the owner with its tested commit and a working token), then one row « Réglages » of round buttons: the look in its colours (with several looks, a tap switches to the next), 🔑 the demo sign-in (green when on), ↺ fresh demo data (confirmed under the row).
- **Looks**: `PREVIEW_LOOKS` (`value=label`, comma separated, Capi's settings block) lists the looks offered, written to the index as `looks`; `PREVIEW_DEFAULT_LOOK` is a preview's when nothing was asked. Capi's: `local` only (« 💻 Dév », the hatched violet of #581; owner's choice 2026-11-30: only the staging server looks like staging, only production like production), so the look pill « 💻 Dév » is not a button; with two looks or more it switches to the next look. Only the web's `APP_ENVIRONMENT` changes, never the data.
- **Safari on the iPhone**: on an iPhone or iPad the panel links a preview as `x-safari-https://…` (iOS 17), so the home-screen panel opens Safari itself rather than an in-app view.

## Merge or ask a fix from the panel (#630)

```text
card of a pull request labelled visuel or à-valider (not a draft), preview running
  ├─ ✓ Fusionner → « Fusionner #n ? Version testée abc1234 » → ✓ Fusionner
  │     panel   writes merge { id, sha, client } to requests/pr-<n>.json
  │     apply   sha still the running commit and the pull request's head?
  │             tailscale whois <client> names PREVIEW_OWNER_LOGIN?
  │             GitHub GraphQL enablePullRequestAutoMerge(SQUASH, expectedHeadOid: sha)
  │             (already mergeable: mergePullRequest, same commit)
  │     card    « Fusion demandée » · « Une nouvelle version arrive » · « Refusée »
  └─ ✎ Corriger → the Claude thread named in the pull request's body, else the pull request
```

- **Who waits for review**: the labels of `PREVIEW_REVIEW_LABELS` (`visuel`, `à-valider`), open, not a draft. The index gives each such preview its tested commit (`sha`: the pull request's head, only when that is the commit running) and its thread link (`threadUrl`).
- **The tested commit**: the confirmation names it and the request carries it; `apply` refuses it if the preview or the pull request moved on, and GitHub refuses it if a push lands after (`expectedHeadOid`). The four required checks still gate the merge, the `main` ruleset is unchanged (no bypass). The merge is the owner's (his token), so `staging.yml` starts as usual.
- **Who asked**: Caddy adds the device's address to `X-Forwarded-For`; the panel believes it only on connections from `caddy` (`PANEL_TRUSTED_PROXY`: another container on the `previews` network, a preview's code included, can't pass as the phone) and keeps it only if it is a tailnet address. `apply` runs `tailscale whois --json <address>` and goes on only if its login is `PREVIEW_OWNER_LOGIN`. No address, no login set, no `tailscale`, an unknown key: refused, counted in the journal, nothing sent to GitHub.
- **Once per request**: each tap gets a new id; `apply` records it (`pr-<n>/.merge`) before calling GitHub, so a request is never sent twice, and writes the outcome there for the card (`asked`, `merged`, `new-commit`, `refused`, `no-token`, `failed`).
- **Corriger** is a link only: the attribution line of the body (`[project thread](https://claude.ai/code/project/…?thread=…)`), kept only when it matches `PREVIEW_THREAD_LINK_PATTERN` in full (checked by `preview.sh` and again by the panel); otherwise the pull request on GitHub. Nothing is sent anywhere.
- **The token**: a fine-grained personal access token of the owner, repository `GregoireBDN/capi` only, Pull requests and Contents read/write, one year, in `/srv/capi-previews/github.env` (mode 600, owner `deploy`) with its expiry date and the owner's tailnet login:

  ```text
  GITHUB_TOKEN=github_pat_…
  GITHUB_TOKEN_EXPIRES=2027-11-29
  PREVIEW_OWNER_LOGIN=<login shown by tailscale whois>
  ```

  Read by `preview.sh apply` only and given to curl on its standard input: never in a container, the panel, the index, a command line or the journal. The index says only whether it is set and when it expires; the panel shows the date a month ahead, and « Fusionner » disappears once it has expired.

- **Generic**: the repository, the labels and the thread link pattern are variables of the Capi block of `preview.sh`; the owner's login lives on the server, not in the repository.

### Why a preview never uses production data

The « Production » setting is the **look** only. A preview runs a pull request's code before anyone has read it: its migrations would run on the real database (no undo), and any bug or bad line could read, change or send away the real finances. The previews also have the demo account's public password and an automatic sign-in. So nothing in the panel can name a database, a secret, an address or a variable outside the allow-list, and the preview stacks are not on the production database's network.

### What stays open (accepted for now)

- **Who reaches the panel**: anyone on the tailnet, like the previews and staging. The tailnet is the owner's devices only; a friend the server is shared with gets 403 from Caddy on the panel, the previews and staging ([friends' access](friends-access.md#in-short), #550); an access gate (Tailscale identity headers or a sign-in) is out of scope of #608. With it someone on the tailnet can only switch a preview's look, its demo sign-in, or reset its demo data. A merge (#630) is the exception: it goes through only for the owner's own tailnet login (`tailscale whois`).
- **The merge token** is a secret on the server: if `deploy` is compromised, it can merge pull requests of this repository once their checks pass (the ruleset still requires them), not push to `main` or change settings. Rotate it yearly, or at once if in doubt (Operate below).
- **Anyone on the tailnet is signed in to a preview**: the demo account, demo data only, the same as typing its public password.
- **Pull request titles** are shown on the portal and the panel: the repository is public, they are not secret.
- **Login CSRF** is not a concern: the demo sign-in signs in the demo account only, on the preview's own origin.

## One-time setup (owner)

Reuses the `deploy` user and its GHCR login (steps 1 and 2 of the [deploy runbook](deploy.md#one-time-setup)). Nothing here needs a secret in GitHub.

- [ ] **Infra**: merge the infra pull request that adds the `capi-pr-*` route, then copy the Caddyfile and reload Caddy (infra repo, `docs/runbooks/caddy-portal.md`).
- [ ] **Directory** (as `ops`):

  ```bash
  sudo install -d -o deploy -g deploy -m 750 /srv/capi-previews
  ```

- [ ] **Tooling**: merge the pull request that adds previews; its staging deploy installs `preview.sh` and the compose files in `/srv/capi-previews` (or run Actions › Staging › Run workflow).
- [ ] **Timer** (as `ops`, from a checkout of main, or `git show origin/main:deploy/systemd/capi-previews.service` etc.):

  ```bash
  sudo cp deploy/systemd/capi-previews.service deploy/systemd/capi-previews.timer /etc/systemd/system/
  sudo systemctl daemon-reload
  sudo systemctl enable --now capi-previews.timer
  ```

- [ ] **Check**: open a pull request that changes the app, wait for the comment, then `journalctl -u capi-previews -n 20` shows `pr-<n>: … is up`, and the address opens from the phone.
- [ ] **List and settings (#608)**: after merging #608 here and its infra pull request, run `deploy/setup-preview-panel.sh` from the Mac (it runs the steps below over `ssh ops@vps`): the `public` and `requests` directories, `panel.env` with `deploy`'s ids, the `capi-previews-apply.path` unit, then the Caddyfile and the portal's `services.yaml` from the infra repo, and reloads Caddy. By hand:

  ```bash
  sudo install -d -o deploy -g deploy -m 755 /srv/capi-previews/public
  sudo install -d -o deploy -g deploy -m 750 /srv/capi-previews/requests
  printf 'PANEL_UID=%s\nPANEL_GID=%s\n' "$(id -u deploy)" "$(id -g deploy)" | sudo -u deploy tee /srv/capi-previews/panel.env
  sudo cp deploy/systemd/capi-previews-apply.service deploy/systemd/capi-previews-apply.path /etc/systemd/system/
  sudo systemctl daemon-reload && sudo systemctl enable --now capi-previews-apply.path
  ```

- [ ] **Merge from the panel (#630)**: `deploy/setup-preview-panel.sh` asks for the token (GitHub › Settings › Developer settings › Fine-grained tokens: repository `GregoireBDN/capi` only, Pull requests and Contents read/write, 1 year), its expiry date and the tailnet login `tailscale whois` gives for the phone, and writes `github.env`. Then check, as `ops`: `sudo -u deploy tailscale whois --json <phone's tailnet address>` names the login (if refused: `sudo tailscale set --operator=deploy`, which replaces the current operator), and after a tap on ✓ Fusionner `sudo cat /srv/capi-previews/requests/pr-<n>.json` has a `client` address, not `null` (else Caddy does not see the device's tailnet address: infra side).

## Operate

| What                    | How (on the server, as `deploy` unless noted)                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| See what runs           | `ls /srv/capi-previews`, `docker ps --filter name=capi-pr-`                                                               |
| Logs of the runs        | `journalctl -u capi-previews -n 50` (as `ops`)                                                                            |
| Run now                 | `sudo systemctl start capi-previews.service` (as `ops`)                                                                   |
| Timer of 30 s (once)    | `deploy/setup-preview-panel.sh` again from the Mac (installs the timer, restarts it)                                      |
| Remove one              | `/srv/capi-previews/preview.sh remove <n>`                                                                                |
| Retry a failed commit   | `rm /srv/capi-previews/pr-<n>/.failed`, then run now                                                                      |
| Fresh demo data         | ↺ in the panel, or `preview.sh remove <n>`, then run now                                                                  |
| Apply settings now      | `sudo systemctl start capi-previews-apply.service` (as `ops`)                                                             |
| Panel logs              | `docker logs capi-previews-panel-panel-1`                                                                                 |
| Pause all previews      | `sudo systemctl disable --now capi-previews.timer` (as `ops`), then remove each                                           |
| Rotate the merge token  | new token on GitHub, then `sudo -u deploy nano /srv/capi-previews/github.env` (token and expiry date), revoke the old one |
| Turn merges off         | delete `GITHUB_TOKEN` from `github.env`: the cards keep « Corriger » only                                                 |
| Why a merge was refused | `journalctl -u capi-previews-apply -n 20` (as `ops`): `pr-<n>: merge <outcome>`                                           |

Sizing: each preview is capped at 384 MB for `api` and for `web`, and 256 MB for its Postgres (`PREVIEW_DB_MEM_LIMIT`, #924); three previews fit next to production and staging on the 8 GB server. `MAX_PREVIEWS`, `MAX_AGE_DAYS`, `PREVIEW_MEM_LIMIT` and `PREVIEW_DB_MEM_LIMIT` can be set in the service (`Environment=`) if that changes.

## Tests

`deploy/test-preview.sh` runs `preview.sh` against a fake `docker` and a file of pull requests (no Docker, network or server), including the index, the `visuel` order, the settings allow-list and the merge (a fake `tailscale` and a fake `curl` for GitHub: who waits for review, the tested commit, the identity check, the token kept off command lines and logs); `node --test deploy/preview-panel/server.test.mjs` tests the panel (origin check, allow-list, escaping, the merge form, the client address and the thread link). The Deploy checks workflow runs both with shellcheck and actionlint. The demo sign-in's guard is `apps/api/src/auth/demo-sign-in.spec.ts`.
