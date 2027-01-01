# Runbook — the app of a pull request on the phone

Every pull request that changes the Expo app can be opened on the owner's iPhone with his computer off (#1328). It is the app's side of the [web previews](previews.md), and shares nothing with their engine.

## How it works

```text
push to a pull request that changes apps/mobile (a branch of this repository, never a fork)
  └─ .github/workflows/mobile-preview.yml
       ├─ target    the commit to build, or nothing when the app was cut from Aperçus
       ├─ build     exports the app's JavaScript for the server it will talk to (no secret)
       ├─ publish   main's scripts: EAS Update, channel pr-<n>, with EXPO_TOKEN; then the comment with the QR code
       └─ remove    on closing: deletes the channel and branch of every closed pull request

« Générer », « Régénérer » or « Couper » on the pull request's card of the Aperçus panel
  └─ repository_dispatch mobile-preview { number, do: publish | cut, id }: the same publish, or the channel deleted

push to main that changes apps/mobile or packages
  └─ the same build and publish, channel staging, QR code in the run's summary

a release that deployed (release.yml succeeded on a tag vX.Y.Z)
  └─ the tag's app, built for production, channel production, QR code in the run's summary

on the iPhone: Expo Go, signed in to the owner's Expo account
  └─ project « Capi » › pr-<n>, or the QR code of the comment
```

The logic is in `scripts/mobile-preview/` (`lib.mjs` holds the rules, tested by `node --test scripts/mobile-preview/lib.test.mjs`).

- **Why EAS Update**: Expo Go opens an update only for an account that owns the project, and only one made for its own SDK (runtime version `exposdk:<sdk>`). A copy served from our own server would have to pass Expo Go's sign-in check, made for a development computer. The bundle is plain JavaScript (`--no-bytecode`), the form every version of Expo Go reads.
- **Which server**: the pull request's own preview, `capi-pr-<n>.gbodin.cloud`, when it changes `apps/api/` or `packages/shared/`; otherwise staging, which is always up. A preview sleeps until it is opened from [Aperçus](https://github.com/GregoireBDN/apercus): open it there first. Tailscale on, demo data only.
- **A new commit** publishes on the same channel: the QR code does not change, close the app and open it again.
- **From the Aperçus panel** ([apercus](https://github.com/GregoireBDN/apercus)): « Ouvrir dans Expo » is the address of the comment. « Générer » publishes any open pull request, one that does not change `apps/mobile` too. « Couper » deletes the channel and marks the comment (`<!-- expo:cut -->`): a push does not publish it again, « Générer » does. The panel follows the run by its name, `Expo pr-<n> <do> <id>`: keep the comment's format and that name in step with `lib/expo.py` there.
- **The project** on Expo is named after `slug` in `apps/mobile/app.json` and created by the first run: no id in the repository.
- **What Expo receives**: the app's bundle, which is public code, and the phone's requests for it. Never an account, an amount or a password: those go from the phone to Capi.
- **eas-cli** has its own lockfile in `scripts/mobile-preview/`, outside the workspace, with the same supply-chain settings: its 400 packages would otherwise move the app's own dependencies. `overrides` there replaces the ones with a high advisory. The dependency audit prints a warning when this lockfile has one (#1982).

## Staging's app, always there

A pull request's app goes away when it is merged. Main's app stays: every push to `main` that changes `apps/mobile/` or `packages/` publishes it on the channel `staging`, which is never removed and always talks to staging (`capi-staging.<domain>`, Tailscale on, demo data).

- **One QR code for good**: in Expo Go, project « Capi » › `staging`, or the QR code in the summary of the workflow's last run on `main`. It only changes when the app moves to another Expo SDK (#1348).
- **A new merge** publishes on the same channel a few minutes later: close the app and open it again. Staging's server is deployed by `staging.yml` at the same time and can be a few minutes behind the app.
- **To publish main's again** without a merge: run « Mobile preview » by hand on `main` (Actions › Mobile preview › Run workflow).

## Production's app, the released version

The owner's real data, in Expo Go, until the installed app exists (#1349–#1355). The channel `production` holds the app of the **released tag**, built for `capi.<domain>` (Tailscale on): never main's, which can be ahead of production's server (#1424).

- **When**: after `release.yml` succeeds on a pushed tag, so once the owner approved the deploy and it passed its health check. The app is built from the tag, with main's copy of `scripts/mobile-preview/`.
- **One QR code for good**: in Expo Go, project « Capi » › `production`, or the QR code in the summary of the run. It only changes with the Expo SDK (#1348). No strip names the server: that is how production looks.
- **By hand**: Actions › Mobile preview › Run workflow on `main`, `version` = the tag (`vX.Y.Z`, on `main`). Needed after a **rollback**, which redeploys an earlier tag without publishing its app: run it with that tag.
- **What it changes for security**: the code that reads the real data on the phone is the one Expo serves on that channel. Whoever holds the owner's Expo account or `EXPO_TOKEN` can replace it: keep the account's second step on, and the token limited as below. The data itself still goes from the phone to Capi only.

## Security: who can publish

`EXPO_TOKEN` has no limit per channel: whoever runs code beside it can publish on `production`, the app that reads the owner's real data, or send the token elsewhere. So the jobs that hold it run nothing a pull request wrote (#1466).

- **Main's scripts only**: `publish` and `remove` check out `main`. The scripts, eas-cli and its lockfile beside the token are the merged ones; a pull request that changes `scripts/mobile-preview/` has its copy tested in `build` (no secret) and run with the token only once merged.
- **The build is data**: what `build` made from the pull request reaches `publish` as an artifact. `publish` copies the bundle's plain files into a folder of its own (a link is refused, and so is a list of files that leaves the folder), and writes the config itself: the project's name and slug are main's, and plugins, hooks, owner, project id and update server are dropped, so nothing in the build is loaded as code or chooses where it goes. The server shown in the comment or the summary must be one of the build's own.
- **Asked from the panel**: the `repository_dispatch` event needs a token that can write to the repository (the owner's merge token, on the server). It carries a number, `publish` or `cut`, and an id, checked by `askedOf`; the app only ever goes to that open pull request's `pr-<n>`, never a fork's, and is built from its latest commit in `build`, without the secret or main's cache.
- **The channel comes from the event**: on a pull request's event `publish` takes the number from GitHub's event file and publishes on `pr-<n>`, whatever else the run was told; a release beside it is refused. `staging` and `production` are published from `main` alone (`publishChannel`, tested in `lib.test.mjs`).

Who can still publish on `production`:

| Who                                                                 | How                                                                                                              |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A merge to `main`                                                   | Changes the scripts or the workflow for the next run; needs the four required checks, as for any change          |
| Whoever can push a workflow file (the owner, the VPS `release` key) | A workflow on a pushed branch reads a repository secret (T22 of the [threat model](../security/threat-model.md)) |
| Whoever holds the owner's Expo account or the token itself          | Publishes without GitHub; keep the account's second step on                                                      |

The Claude GitHub App, which the agent sessions push with, cannot push `.github/workflows/**`: a change to this workflow is handed to the owner as a patch and pushed by him. If a doubt appears, revoke the token on expo.dev, create another and replace the secret. A token for production alone, or signed updates, wait for the installed app (#1349–#1355).

## One-time setup (owner)

Without the secret, the app is built and nothing is published.

1. [expo.dev › Access tokens](https://expo.dev/settings/access-tokens): create a token named `capi-github`, limited to selected accounts: his own only, role **Developer**.
2. [GitHub › Actions secrets](https://github.com/GregoireBDN/capi/settings/secrets/actions/new): name `EXPO_TOKEN`, value the token.
3. On the iPhone, sign in to Expo Go with the same account.

To turn it off, delete the secret and revoke the token.

## When it does not open

| On the iPhone                             | Cause                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| « This project belongs to… »              | Expo Go is signed in to another account                                                                 |
| « requires a newer version » or older SDK | Expo Go moved to another SDK: move the app (#1348)                                                      |
| « Capi ne répond pas »                    | Tailscale is off, or the preview is still being built or gave its slot to another ([list](previews.md)) |
| The previous version shows                | Close the app in Expo Go and open it again                                                              |
