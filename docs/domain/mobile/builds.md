# The installed app: identity, builds, and staying compatible with the API (#1500)

What the phone app is once it is installed for good, without Expo Go. Everything here is in the repository and needs no Apple account; the signed build and TestFlight are in [`docs/runbooks/mobile-builds.md`](../../runbooks/mobile-builds.md) (#1350).

## In short

- **Three apps from one code base**, installed side by side: production, staging, development. `APP_VARIANT` chooses (`apps/mobile/app.config.ts`); the profiles of `apps/mobile/eas.json` set it.
- **Production's and staging's apps only talk to their own server**: a build with another `EXPO_PUBLIC_API_URL` stops.
- **The app's version is the release it was built from** (`APP_VERSION`, the tag); its build number is the run's (`APP_BUILD`).
- **The app names its contract with the API in every request**; the API answers 426 to one it no longer serves, and the app then shows « Mets à jour Capi » and nothing else.
- **An API change never breaks the app of the last release**: add first, remove one release later, and raise the minimum only then.

## The three apps

| `APP_VARIANT`              | Name on the phone | Identifier                  | Link scheme    | Icon        | Server                              |
| -------------------------- | ----------------- | --------------------------- | -------------- | ----------- | ----------------------------------- |
| `production`               | Capi              | `cloud.gbodin.capi`         | `capi`         | white       | `https://capi.gbodin.cloud`         |
| `staging`                  | Capi Staging      | `cloud.gbodin.capi.staging` | `capi-staging` | yellow      | `https://capi-staging.gbodin.cloud` |
| `development` (or not set) | Capi Dev          | `cloud.gbodin.capi.dev`     | `capi-dev`     | pale violet | staging, or `EXPO_PUBLIC_API_URL`   |

- `app.json` holds what every build shares (permission texts, privacy manifest, launch screen, plugins); `app.config.ts` dresses it as the variant. `pnpm --filter @capi/mobile exec expo config --json` shows the result; `--type introspect` shows the `Info.plist`.
- **Without `APP_VARIANT`** the app is the development one: Expo Go (which ignores the identifier and shows the project's name, « Capi »), the pull requests' and staging's Expo Go links, the simulator build of the screenshots (`e2e/build-ios.sh`, which reads the Xcode project's name instead of writing it).
- Both servers are reached **over Tailscale** until the public go-live (ADR 0010): the installed app needs Tailscale on, like the web app. The strip across the top (« Staging », « Aperçu 1234 », « Local ») still comes from the server's address, whatever the variant.
- The identifiers are free to change until the owner registers them at Apple (#1350); after that they are the apps' names for good.
- A trip to Google (« Photo Google », #1580) comes back by `capi://…` inside the sign-in window itself, so it works in every variant; a link opened from outside (`capi://…`) reaches production's app only.
- **The invitation's link** of production's site opens production's app (Associated Domains, #1666): [how](session.md#an-invitations-link-opens-the-app-1666). Staging's site is never public, so its app asks for none.

## Icon and launch screen

`apps/mobile/assets/app/`, drawn from the 2026-12-23 logo (`apps/web/public/brand/capi-icone.svg`): `icon*.png` are 1024 px squares without transparency nor rounded corners (the iPhone rounds them), one colour per variant as on the web (white, staging's yellow). The launch screen (`expo-splash-screen`) is the mark alone, 120 points wide, on the page's background, light (`#eef1f6`) and dark (`#0b0d14`): the [opening](opening.md)'s cover then takes over with the same mark at the same place, without a flash. Expo Go shows its own launch screen, never this one.

## What the iPhone asks, and what Apple is told

| What                          | Text or value                                                                   | Asked when                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Camera                        | « Capi prend en photo le reçu d’une dépense ou la photo d’un contact. »         | The first photo of a receipt or of a contact                                        |
| Photos                        | « Capi range le reçu ou la photo d’un contact que tu choisis dans tes photos. » | Never in practice: the iPhone's own picker hands over only the chosen picture       |
| Face ID                       | « Capi s’ouvre avec Face ID. »                                                  | The first time Capi opens with a session                                            |
| Microphone, dictation         | « Capi écrit ta question quand tu la dis. Ta voix reste sur ton iPhone. »       | The first tap on the assistant's microphone (#1678); dictation's own question never |
| Files (« Fichiers »)          | no permission: the iPhone's picker hands over the chosen file                   | Never                                                                               |
| Files shared from another app | no permission: the iPhone hands over a copy (`CFBundleDocumentTypes`: PDF, CSV) | Never, Capi is offered in the share sheet ([Documents importés](filing.md), #1640)  |
| Notifications                 | the iPhone's own question, no text of Capi's                                    | The first time « Cet iPhone » is switched on in Réglages › Notifications (#1352)    |
| Location, contacts, tracking  | not asked                                                                       | Never                                                                               |

- **The microphone's text is written twice**, in `expo-image-picker`'s plugin and in `expo-speech-recognition`'s: `false` in the first takes it away from the second, and an iPhone closes an app that opens its microphone without one. The sound is not « collected » in Apple's sense: it never leaves the iPhone.
- **Language**: the app is French only (`CFBundleDevelopmentRegion`, `CFBundleLocalizations`), so the iPhone's own buttons in these questions are in French.
- **Encryption** (`ITSAppUsesNonExemptEncryption: false`): the app uses the iPhone's own encryption only (HTTPS, and until #1625 AES-GCM of the system to read what an older version kept), which Apple exempts from its export paperwork.
- **Privacy manifest** (`ios.privacyManifests`, written to `PrivacyInfo.xcprivacy`): no tracking, no tracking domain; collected and linked to the account, for the app to work: email, name, user id, financial information, photos (receipts, contacts), other content (notes, documents), the device id (Apple's push token, #1352); and, for Capi's own count of its testers' use (#1681, [the counters](../usage.md)), product interaction, declared « analytics », never tracking. The four system APIs React Native and Expo read (user defaults, file timestamps, boot time, disk space) are declared with their reasons. A new native module that reads another one adds its line here; a new kind of data sent to the server adds its line here, in `docs/gdpr/` and on `/confidentialite`.

A spec (`src/lib/app-config.test.ts`) checks the variants, the profiles of `eas.json`, the permission texts and the manifest.

## Build profiles (`eas.json`)

| Profile       | Variant       | For                               | Update channel |
| ------------- | ------------- | --------------------------------- | -------------- |
| `production`  | `production`  | TestFlight, the owner's real data | `production`   |
| `staging`     | `staging`     | TestFlight, demo data             | `staging`      |
| `development` | `development` | The simulator, by hand            | none           |

- **Version**: `APP_VERSION` is the release's tag (`v0.15.0` or `0.15.0`), so the app in TestFlight says which Capi it is; a staging build takes the last tag. **Build number**: `APP_BUILD`, a number that only grows (the workflow run's). Both are read by `app.config.ts` (`appVersionSource: local`); without them the app says `0.0.1`, which never reaches TestFlight.
- **Expo's project** is named by the build (`EAS_PROJECT_ID`), never written in the repository.
- **Channels** are those of the Expo Go links ([mobile previews](../../runbooks/mobile-previews.md)). They are only names here: the installed app does not have `expo-updates`, so a new version reaches it through TestFlight alone. If #1350 adds code updates without a build, the installed app's get their own runtime version, apart from Expo Go's `exposdk:…`, and `docs/gdpr/processors.md` changes (Expo would then see each phone's address).
- **Who builds**: `mobile-build.yml`, after each release that deployed (production) or by hand (either profile), on Expo's Macs, then TestFlight: [`docs/runbooks/mobile-builds.md`](../../runbooks/mobile-builds.md) (#1350).

## Staying compatible with the API

The API and the web app are deployed together; an installed app is not. Between a release and the moment the phone takes the new app (TestFlight, a few minutes to a few days), **the app of the previous release talks to the new API**.

**How it is told apart**

- The app sends `X-Capi-App-Contract: <n>` with every request (`src/lib/session-fetch.ts`), `n` being `APP_CONTRACT` of `src/lib/contract.ts`: a whole number, the same in Expo Go, a preview or an installed app, because it belongs to the code and not to a build. A release's version would not do: main's app and a pull request's have none.
- The API (`apps/api/src/common/http/app-contract.ts`) answers **426** `app_update_required` to a contract under `MIN_APP_CONTRACT`, on every route and before anything is read or written. No header (the web app, the MCP, an access token) is always served. The web origin's proxy passes the header on.
- The app, on any 426, shows « Mets à jour Capi » over everything, signed in or not (`src/nav/Outdated.tsx`): the installed app opens TestFlight, Expo Go says to close and reopen Capi. « Réessayer » asks again.

**The rule for a change to the API**

1. **Adding is free**: a new route, a new optional field in a request, a new field in an answer. An older app ignores it. Nothing to raise.
2. **Anything an older app would trip on goes in two releases**: a route or a field removed or renamed, a field that becomes required, a value an older app does not know in a list it shows, a different meaning for the same field.
   - Release A: the API serves both the old and the new way; the app moves to the new one and, in the same pull request, `APP_CONTRACT` goes up by one.
   - Release B, once A's app is in TestFlight: the API drops the old way and `MIN_APP_CONTRACT` becomes that number. A's app and later pass; older ones see « Mets à jour Capi ».
3. **Never both in one release**: the app that would pass is not on the phone yet. A spec refuses a minimum above what the repository's app sends.
4. **A security fix that cannot wait** may raise the minimum at once: say so in the pull request, and ship the app's build with the release.

The generated client (`apps/mobile/src/api/`) changes with the API in the same pull request, so the type check tells which screens a change touches; it says nothing of the app already installed, which is what this rule is for.
