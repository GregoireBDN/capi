# Phone app (`apps/mobile`)

The Expo app that will replace the web app on the phone (epic #1325, decision in [ADR 0015](../adr/0015-expo-app.md)). Today: the home screen, adding an expense and a simple sign-in. The web app stays in service.

## Running it

```bash
pnpm install && pnpm generate
pnpm --filter @capi/mobile start   # then scan the QR code with the iPhone
```

- **Expo Go** (App Store) runs SDK 58, with the same free Expo account on the computer (`npx expo login`) and on the phone.
- It talks to **staging** (demo data, Tailscale on). Another server: `EXPO_PUBLIC_API_URL=https://…`, the web origin, never the API's port.
- `pnpm --filter @capi/mobile exec expo export -p web` builds a browser version, for screenshots only: serve it on an origin that forwards `/api` to the API.

## Folders

| Folder         | What it holds                                                                         |
| -------------- | ------------------------------------------------------------------------------------- |
| `src/app/`     | The routes (Expo Router): one file per screen, with a French address as on the web    |
| `src/<area>`   | The parts of a screen (`home`, `add`)                                                 |
| `src/ui/`      | The shared components, all of them in the [gallery](#gallery)                         |
| `src/gallery/` | The gallery's examples, made-up figures only                                          |
| `src/lib/`     | Plain logic and the phone's services: session, queries, amounts, days, theme, haptics |
| `src/api/`     | The generated client, never edited (`pnpm generate`)                                  |

`#/` is `src/`. A folder never imports one that imports it back, and the size limits of the `capi-propre` skill apply (`pnpm arch:check`).

## Conventions

- **Panels** are the iPhone's own half panel: `presentation: 'formSheet'` on the route, with its grabber. A swipe down closes it; no ✕ and no full screen (#1308). Its page starts with `Sheet` (`src/ui/Sheet.tsx`): without it, react-native-screens moves the page's first scroll view by itself and the content can stay out of sight on a real iPhone, never in a browser.
- **Haptics**: `haptic` of `lib/haptics.ts`, one feel per meaning, never `expo-haptics` directly: `choice` (something chosen), `open` (a panel opens, a step turns), `key` (a small key, a switch), `done`, `refused`. A tap that changes nothing stays silent.
- **Touch**: everything tapped is a `Press`, at least 44 × 44 points, with an `accessibilityLabel` when it has no text.
- **Keyboard**: the phone's own (`decimal-pad` for an amount, read by `typedAmount` / `typedCents`, never a float). What must stay in reach rides on it with `useKeyboardLift`.
- **Icons**: `lucide-react-native`. A category's comes from its stored name through `categoryIcon`, an account's from `ACCOUNT_ICONS`, the same as on the web.
- **Colours and radii**: `useTheme()`, light and dark; no colour written in a screen. The values are `src/lib/tokens.ts`, generated from [`DESIGN.md`](../../DESIGN.md) by `node scripts/mobile-tokens.mjs --write` and checked by `pnpm lint`. Inside a `Sheet`, `useTheme()` gives the panel's own colours by itself.
- **Text**: `T`. It follows the phone's text size up to 1.25 (`LARGEST_TEXT`), 1.1 where the room is counted (`TIGHT_TEXT`: tiles, months); a big figure keeps its size and shrinks to fit.
- **Amounts and days**: integer cents until `lib/money.ts` shows them; `YYYY-MM-DD` strings, today in Europe/Paris (`lib/days.ts`).
- **Data**: the generated functions, through the queries of `lib/queries.ts` (TanStack Query). No `fetch` in a screen, no figure computed on the phone that the API can give.
- **Privacy**: nothing is logged; no analytics or crash service.

## Components

Look for one here (or in the gallery) before writing one; a new one gets its example in `src/gallery/`.

| For                    | Component                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| A figure               | `BigFigure` with its `FigurePill`, `Amount`                                                          |
| A list                 | `Card`, `Row`, `Disc`, `SectionTitle`                                                                |
| A share                | `Meter`, `MeterBackdrop`, `SplitBar`, `Legend`; `Hatch` for what is only expected                    |
| A choice               | `ChoiceTiles` (few, short), `ChoiceRows` (longer names)                                              |
| A form                 | `SwitchRow`, `TextRow`, `SettingRow`                                                                 |
| An action              | `Button` (`solid`, `quiet`, `danger`), `RoundKey`                                                    |
| A chart under a finger | `TouchCurve`, `TouchBars`                                                                            |
| Months                 | `MonthBar`, `MonthPicker`, `YearCalendar`                                                            |
| Nothing or a failure   | `EmptyState`, `LoadError` (a failed query), `ErrorScreen`                                            |
| A panel                | `Sheet`, `PanelPages`, `KeyboardDock`, `SaveDock` (« Enregistrer », « Supprimer » below), `StepDock` |

- **A panel's route** takes its options from `panelOptions` (`ui/Sheet.tsx`), so its height never changes with its content. `useUnsaved` asks « Abandonner la saisie ? » when something was typed; call the `letGo` it returns before closing after a save.
- **A page inside a panel** is a `PanelPages` page, never a second panel on top.
- **Picking a month**: `askMonth({ …, onPick })` (`ui/ask-month.ts`) opens the `/mois` panel.
- **The pictures** of `ErrorScreen` (`assets/errors/`) are the web app's, turned into PNG; their licence is beside them.

## Gallery

`/galerie` shows every component, in light or dark as the phone is, with a key for the largest text. It exists in development and in a build made with `EXPO_PUBLIC_GALLERY=1`; elsewhere its address leads to the sign-in or the home screen. It needs no server and no sign-in. One part has its own address, for screenshots: `/galerie/<couleurs|montants|lignes|barres|boutons|choix|vides|erreurs|courbes|calendrier|panneaux>`, and its two panels `/galerie/fiche` and `/galerie/etapes`. On the phone: `exp://<host>:<port>/--/galerie`.

## Session

The app uses the web app's cookies, kept by the phone, and holds no token itself. `lib/session-fetch.ts` is the client's `fetch`:

- it gives up after 10 seconds;
- a 401 renews the session once, shared by the requests refused together, then sends the request again;
- only a 401 of the renewal means signed out. No answer or a server error shows « Capi ne répond pas », never the sign-in screen (#292).

Every failure reaches the screens as an `ApiError` with its `status` (0: no answer). `saveFailure` turns it into the panel's words: no answer, data locked (423, a session without its [data key](data-key.md): only a sign-in with the password opens it for now), or the error's number. A write with a `key` goes through `sendAgain`, twice more when it got no answer.

Signing in with Google, passkeys and the proof of work after failed tries come with #1332 and #1351.

## Versions

Expo Go runs one SDK, so the SDK is moved for the whole app at once (#1348). The versions of `react`, `react-native` and the `expo-*` packages are exact and are those of the SDK; never bump one alone. React differs from the web app's: add no dependency on `@capi/ui`, which is made for the browser.

## Tests

- `pnpm --filter @capi/mobile test`: the plain logic, in Node (`src/**/*.test.ts`, no React Native).
- **iPhone screenshots** (#1327, `mobile-ios.yml`): a pull request that changes `apps/mobile/` is built for iOS and played on a simulator, against its own API with demo data. An app that does not build, crashes at start or loses a screen fails the check. The run's summary links one page with every screenshot, light and dark.
- A pull request that changes `apps/mobile/` gets the `visuel` label: the owner tries it on his iPhone before the merge, with his computer off. Its app is published for Expo Go with a QR code on the pull request, and talks to the pull request's own preview, with fresh demo data ([mobile previews](../runbooks/mobile-previews.md), #1328).

### Adding a screen to the screenshots

A flow is a file of `apps/mobile/e2e/flows/` ([Maestro](https://docs.maestro.dev)): it starts with `runFlow: sign-in.yaml`, goes to the screen by what is written on it (a text or an `accessibilityLabel`, the whole of it) and ends each stop with `takeScreenshot: <screen>-<n>-<what>`. Wait with `extendedWaitUntil`, never a fixed pause. Each flow is played in light then dark mode by itself. A new part of the [gallery](#gallery) is a few lines in `galerie.yaml`.

The scripts of `apps/mobile/e2e/` are what the workflow runs, and run on any Mac with Xcode, an iOS simulator, Homebrew's `postgresql@17` and Maestro. The app is a release build with its JavaScript inside, not Expo Go. Its native part is kept in a cache under Expo's fingerprint, so only a change of a native module or of `app.json` pays for a full Xcode build. A cloud session, which cannot download an artifact, gets the pictures out of the run's log with `e2e/read-captures.mjs`.
