# The installed app's builds and TestFlight (#1350)

How Capi gets on the iPhone for good: a signed build, made on Expo's Macs and sent to TestFlight. What the app is (identity, profiles, compatibility with the API): [`docs/domain/mobile/builds.md`](../domain/mobile/builds.md).

## In short

- **A release that deployed builds its app**: after `release.yml` succeeds on a tag, `mobile-build.yml` asks Expo for the `production` profile of that tag, version = the tag, build number = the run's. Expo builds, signs and uploads to TestFlight on its own; the iPhone's TestFlight app then offers the new version. No cable, no Mac.
- **By hand**: « Mobile build » › Run workflow, with the profile (`production` or `staging`) and a release tag (empty = the last one). Staging's app is main's code under the last release's version.
- **Expo's free plan allows 15 iPhone builds a month**: one per release is far under it, which is why no push to `main` builds anything.
- **No code update without a build**: the installed app has no `expo-updates`, a new version always comes through TestFlight. Adding it changes `docs/gdpr/processors.md` and `/confidentialite` first ([builds](../domain/mobile/builds.md#build-profiles-easjson)).

## Why Expo's Macs (EAS Build)

`eas build --local` on a GitHub Mac would keep the signing key in the repository's secrets, but that key, its provisioning profile and their yearly renewal would then be handled by hand. With EAS Build the owner signs in to Apple once in his own terminal and Expo creates, keeps and renews them; the repository holds no Apple secret at all. Expo is already listed for this in [`docs/gdpr/processors.md`](../gdpr/processors.md): it builds from the repository's public code and sees no user data.

## What is where

| What                                                 | Where                                                                                                         | Secret       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------ |
| `EXPO_TOKEN`                                         | Repository secret (already there for the Expo Go links)                                                       | Yes          |
| `EAS_PROJECT_ID`                                     | Repository variable: Expo's project id, the one in the Expo Go links                                          | No           |
| `ASC_APP_ID`, `ASC_APP_ID_STAGING`                   | Repository variables: each app's « Identifiant Apple » (App Store Connect › the app › Informations sur l'app) | No           |
| Distribution certificate, provisioning profile       | Expo, created by `eas credentials`                                                                            | Kept by Expo |
| App Store Connect API key (the upload to TestFlight) | Expo, created by `eas credentials`                                                                            | Kept by Expo |

`scripts/mobile-preview/build.mjs` writes the version, the build number, the project and the App Store Connect app into the checked-out `eas.json` before it asks for the build: Expo's Macs only know the variables written in the profile. The rules are in `lib.mjs` (`buildPlan`, `plannedEas`), tested by `lib.test.mjs`.

On Expo's Mac, after the install, the `eas-build-post-install` script of `apps/mobile/package.json` generates the API client (git-ignored) and builds the workspace packages the app imports.

## Once, by the owner

1. **At Apple**: register the identifier `cloud.gbodin.capi` (Identifiers › App IDs, with Push Notifications and Associated Domains) and create the app in App Store Connect (iOS, French, that identifier). Same for `cloud.gbodin.capi.staging` if staging's app is wanted.
2. **In his terminal**, in `apps/mobile`, with the profile's variables: `eas credentials --platform ios`, profile `production`. He signs in to Apple there (password and code typed in the terminal, nowhere else); Expo creates the distribution certificate and the provisioning profile, and, under « App Store Connect: Manage your API Key », the key that uploads to TestFlight.
3. **On GitHub**: the variables of the table above.
4. **In TestFlight** (App Store Connect › the app › TestFlight › Tests internes): a group with his own Apple account, automatic distribution on. Internal testers need no Apple review. On the iPhone: the TestFlight app, signed in with that account.
5. **Notifications** (#1352), once, before the first build that carries them: the app now asks for the push entitlement, which the provisioning profile must hold. At Apple (Identifiers › `cloud.gbodin.capi`), tick Push Notifications again if `eas credentials` unticked it; then in his terminal `eas credentials --platform ios`, profile `production`, « Build Credentials » › remove the provisioning profile and let Expo make a new one. A build whose profile lacks it fails at Expo with « Provisioning profile doesn't include the aps-environment entitlement ». The server's side (Apple's key, four variables) is in [`notifications.md`](../domain/notifications.md#the-installed-app-1501).
6. **The invitation's link** (#1666), once, before the first build that carries it: the app now asks for the site's links (`com.apple.developer.associated-domains`), which the provisioning profile must hold too. At Apple (Identifiers › `cloud.gbodin.capi`), tick **Associated Domains** and save; then the profile is made again as in step 5. A build whose profile lacks it fails at Expo with « Provisioning profile doesn't include the com.apple.developer.associated-domains entitlement ». After the public go-live (#579), from any network: `curl -i https://capi.gbodin.cloud/.well-known/apple-app-site-association` answers 200 and JSON, without a redirect, and `https://app-site-association.cdn-apple.com/a/v1/capi.gbodin.cloud` the same within a day.
7. **The testers' link** (#1666), once Apple has accepted the first build for external testers: App Store Connect › the app › TestFlight › the external group › Testers › Public Link, with a tester limit. The link goes in `TESTFLIGHT_URL` of the server's `.env`, and the invitation email gets its « Installer l'app » button. Anyone who has the link can install the app, but an account still needs an invitation.

## When a build fails

- The run's summary names Expo's build; its log is on expo.dev › the project › Builds.
- « the App Store Connect app of … is not set »: the repository variable is missing.
- A build older than #1500 cannot be made: `v0.15.0` and before have no build profile.
- Apple refuses a build number it already has for a version: run the workflow again, the run's number grows.
- The upload passed but TestFlight shows nothing: Apple processes a build for 5 to 30 minutes, and emails the owner if it refuses it.
