# Runbook — the app of a pull request on the phone

Every pull request that changes the Expo app can be opened on the owner's iPhone with his computer off (#1328). It is the app's side of the [web previews](previews.md), and shares nothing with their engine.

## How it works

```text
push to a pull request that changes apps/mobile (a branch of this repository, never a fork)
  └─ .github/workflows/mobile-preview.yml
       ├─ build     exports the app's JavaScript for the server it will talk to (no secret)
       ├─ publish   EAS Update, channel pr-<n>, with EXPO_TOKEN; then the comment with the QR code
       └─ remove    on closing: deletes the channel and branch of every closed pull request

push to main that changes apps/mobile or packages
  └─ the same build and publish, channel staging, QR code in the run's summary

on the iPhone: Expo Go, signed in to the owner's Expo account
  └─ project « Capi » › pr-<n>, or the QR code of the comment
```

The logic is in `scripts/mobile-preview/` (`lib.mjs` holds the rules, tested by `node --test scripts/mobile-preview/lib.test.mjs`).

- **Why EAS Update**: Expo Go opens an update only for an account that owns the project, and only one made for its own SDK (runtime version `exposdk:<sdk>`). A copy served from our own server would have to pass Expo Go's sign-in check, made for a development computer. The bundle is plain JavaScript (`--no-bytecode`), the form every version of Expo Go reads.
- **Which server**: the pull request's own preview, `capi-pr-<n>.gbodin.cloud`, when it changes `apps/` or `packages/`, which are what gives it one; otherwise staging. Tailscale on, demo data only.
- **A new commit** publishes on the same channel: the QR code does not change, close the app and open it again.
- **The project** on Expo is named after `slug` in `apps/mobile/app.json` and created by the first run: no id in the repository.
- **What Expo receives**: the app's bundle, which is public code, and the phone's requests for it. Never an account, an amount or a password: those go from the phone to Capi.
- **eas-cli** has its own lockfile in `scripts/mobile-preview/`, outside the workspace, with the same supply-chain settings: its 400 packages would otherwise move the app's own dependencies. `overrides` there replaces the ones with a high advisory.

## Staging's app, always there

A pull request's app goes away when it is merged. Main's app stays: every push to `main` that changes `apps/mobile/` or `packages/` publishes it on the channel `staging`, which is never removed and always talks to staging (`capi-staging.<domain>`, Tailscale on, demo data).

- **One QR code for good**: in Expo Go, project « Capi » › `staging`, or the QR code in the summary of the workflow's last run on `main`. It only changes when the app moves to another Expo SDK (#1348).
- **A new merge** publishes on the same channel a few minutes later: close the app and open it again. Staging's server is deployed by `staging.yml` at the same time and can be a few minutes behind the app.
- **To publish main's again** without a merge: run « Mobile preview » by hand on `main` (Actions › Mobile preview › Run workflow).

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
