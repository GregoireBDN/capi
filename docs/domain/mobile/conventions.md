# Phone app: What every screen follows

Part of the phone app's doc: [index](../mobile-app.md).

## Running it

```bash
pnpm install && pnpm generate
pnpm --filter @capi/mobile start   # then scan the QR code with the iPhone
```

- **Expo Go** (App Store) runs SDK 58, with the same free Expo account on the computer (`npx expo login`) and on the phone.
- It talks to **staging** (demo data, Tailscale on). Another server: `EXPO_PUBLIC_API_URL=https://…`, the web origin, never the API's port.
- `pnpm --filter @capi/mobile exec expo export -p web` builds a browser version, for screenshots only: serve it on an origin that forwards `/api` to the API.

## Folders

| Folder         | What it holds                                                                                                                                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`     | The routes (Expo Router): one file per screen, at the web app's address                                                                                                                                                                            |
| `src/nav/`     | The tab bar, the page headers, the strip of the server, the pages to come                                                                                                                                                                          |
| `src/<area>`   | The parts of a screen (`home` and its `editor`, `add`, `capture`, `auth`, `operations`, `owed`, `budget`, `accounts`, `investments`, `reserves`, `review`, `forecast`, `flow`, `statements`, `documents`, `cars`, `salary`, `categories`, `rules`) |
| `src/ui/`      | The shared components, all of them in the [gallery](#gallery)                                                                                                                                                                                      |
| `src/gallery/` | The gallery's examples, made-up figures only                                                                                                                                                                                                       |
| `src/lib/`     | The phone's own services: session, queries, words for a day, theme, haptics                                                                                                                                                                        |
| `src/api/`     | The generated client, never edited (`pnpm generate`)                                                                                                                                                                                               |

`#/` is `src/`. A folder never imports one that imports it back, and the size limits of the `capi-propre` skill apply (`pnpm arch:check`).

## Navigation

- **Tab bar** (`ui/TabBar.tsx`, wired in `nav/AppTabBar.tsx`): the web's capsule, icons alone: Accueil, Budget, « + », Opérations (« À revoir » count), Menu (« À faire » count). It is the iPhone's own glass on iOS 26. « + » adds an expense and never navigates.
- **Routes**: `(onglets)/` holds the four places. « Menu » is a native stack (`(menu)/`), so its pages keep the bar and go back with the iPhone's edge swipe; a tap on the current tab goes back to its first page, then to its top. Panels (`/ajouter`, `/mois`) are above the tabs, in the root stack.
- **Addresses are the web app's** (`/owed/12`, `/month-review?month=…`), so a notification or a shared link opens the same page in both; `/dashboard` leads to the home screen. Only what the web does not have is the app's own (`/ajouter`, `/mois`, `/galerie`, the [ways in](session.md#signing-in-1332)).
- **`lib/pages.ts`** lists every page, the Menu's rows and their order; `nav/page-icons.ts` their icons. A page not built yet needs nothing: `(menu)/[...page].tsx` shows `ToCome`. To build one, add its file (`(menu)/subscriptions.tsx`), which then answers instead.
- **A page** is a `Screen` (`nav/Screen.tsx`: room for the bar, pull to read again) starting with `PageHeader`: its picture, its name; the eye goes beside « Capi » above it, after the magnifier of the search that finds anything (not on the home screen, which has its field; #1570, the `/rechercher` panel, [`search.md`](../search.md)). With `back`, the picture wears a « ‹ ».
- **The top of a page is two lines, always in sight** (the owner, 2026-12-27: « je veux toujours les deux lignes », one line of many keys « fait bizarre »): « Capi » with the eye (and the crossed-out cloud), then the page's header. `PageHeader` hands itself to the top of its `Screen` or `ScreenList` from wherever the page draws it (`nav/head-slot.tsx`), and the rows fade as they pass under it, no line. At the page's very top the header is whole (tile, big title, the line under it); once the page has moved it folds into one small line (the small tile, « ‹ » a mark on its corner when the page goes back, the title, then the month or the few words at the end) and « Capi » gets a little smaller; it opens again only at the very top. **Folded, the two lines sit in a floating capsule of glass** (the owner's « Capsule flottante », 2026-12-27, as the tab bar): the header lies over the scrolling area, which keeps its room free at the top, so the rows pass under the capsule and folding moves nothing (`Capsule` in `nav/Screen.tsx`, `ui/Glass.tsx`: iOS 26's glass, elsewhere the card's colour, blurred in a browser); at the very top nothing is drawn behind it. Its corner is concentric with the keys in it (the eye 7px from its top and end, the month's key 13px), and a page with its own picture (the home's calendar leaf) drops its few words from the folded line. « Capi » is the website's wordmark, drawn (`Name` in `ui/Wordmark.tsx`). The same on the website on a phone ([web shell](../web-shell.md)). What moves between months or years goes with it: wrap it in `Pinned` (`MonthBar`, the year's keys), and the header draws it under its title, in place of its line of words, as one small line « ‹ Décembre 2026 › » (`ui/TurnLine.tsx`, `InHeader`; the owner, 2026-12-27: as on the website, never a row of its own under the header, which made it too tall). Nothing else is pinned: a search, filters and tabs scroll with the page.
- **Going back** (the owner, 2026-12-27, after a statement opened from the home screen left him with no way to the Menu):
  - **« ‹ » leads where it says**, whatever was open before: `back` names the page above (`label`, `href`), and the key goes to it (`router.dismissTo`), back to the page under this one when it is that one, in this page's place otherwise. Never `router.canGoBack() ? router.back() : …`: what is under a page depends on where it was opened from. A page that leaves by itself (a statement confirmed, a document closed) names where it goes the same way.
  - **The Menu is always under its pages** (`MenuUnder` in `(menu)/_layout.tsx`, the rule in `nav/menu-under.ts`): a page opened from the home screen, another tab, a panel or a link lands alone in the Menu's stack, and gets the Menu under it at once. So the edge swipe always has somewhere to go, and a tap on « Menu » finds the Menu.
  - **« Menu » always opens the Menu**: from another tab it closes the pages left open over it first (`AppTabBar`); on a page of the Menu, as every current tab, it goes back to the first page.
- **A long list** is a `ScreenList` (same file): the page's rows are a `FlatList`'s, so only those on screen are drawn, and `onEnd` reads the next page.
- **Modules**: `useModules()` answers from `/api/modules`, read again each time the app or the Menu comes back. A module switched off loses its rows in the Menu, its dashboard cards and its accounts in « Soldes »; its address says « Module coupé ». It hides only, never a figure ([modules](../modules.md)).
- **Mode discret**: the eye turns on the mode of `@capi/shared/discreet`; every formatter then answers `HIDDEN_AMOUNT`, which `T` draws as a grey pill. The navigators draw their screens anew (`Redraw`), so none keeps an amount written before; a new navigator needs it too. A new formatter goes through `maskAmount`, and an amount is always shown by a `T`.
- **A tester's picture** (#1687, [`feedback.md`](../feedback.md)): the screen covers itself while it is taken, so a text is a `T`, a field and an image those of `ui/covered.tsx`, never React Native's (`covered.test.ts`).
- **Theme** (Menu › Réglages): drawn at once, then saved on the account like on the web. The theme and the discreet mode are also kept on the phone (`lib/device.ts`, `expo-secure-store`), to be right from the first screen.
- **Server**: a strip across the top names any server but production, « Staging » or « Aperçu 1234 » in green, « Local » in violet (`lib/server.ts`, from the address it talks to).

## Conventions

- **A page behind a guard says where it leads** (`redirectTo` on each `Stack.Protected` of `src/app/_layout.tsx`): left to itself, the router of an iPhone opens the page with the shortest name (« Mot de passe oublié » instead of the sign-in, #1327), while a browser build does not show it.
- **Panels** are the iPhone's own half panel: `presentation: 'formSheet'` on the route, with its grabber. A swipe down closes it; no ✕ and no full screen (#1308). Its page starts with `Sheet` (`src/ui/Sheet.tsx`): without it, react-native-screens moves the page's first scroll view by itself and the content can stay out of sight on a real iPhone, never in a browser.
- **Toasts** (#1628): `toast({ text })` once something is done, `toastFailed(text)` when it is not, `tone: 'info'` when there is nothing to do; an `action` is « Annuler » or one short verb. The bubble comes from the top, over the panels too (`FullWindowOverlay` on the iPhone), one at a time; a swipe up sends it away. Its words: [three versions › Toasts](../three-versions.md#toasts-1628).
- **Haptics**: `haptic` of `lib/haptics.ts`, one feel per meaning, never `expo-haptics` directly: `choice` (something chosen), `open` (a panel opens, a step turns), `key` (a small key, a switch), `done`, `refused`. A tap that changes nothing stays silent.
- **Touch**: everything tapped is a `Press`, at least 44 × 44 points, with an `accessibilityLabel` when it has no text.
- **Keyboard**: the phone's own (`decimal-pad` for an amount, read by `typedText` / `typedCents`, never a float). What must stay in reach rides on it with `useKeyboardLift`. A page with fields under the amount scrolls above it (`automaticallyAdjustKeyboardInsets`, in `MoneyPage`).
- **Icons**: `lucide-react-native`. A category's comes from its stored name through `categoryIcon`, an account's from `ACCOUNT_ICONS`, the same as on the web.
- **Colours and radii**: `useTheme()`, light and dark; no colour written in a screen. The values are `src/lib/tokens.ts`, generated from [`DESIGN.md`](../../../DESIGN.md) by `node scripts/mobile-tokens.mjs --write` and checked by `pnpm lint`. Inside a `Sheet`, `useTheme()` gives the panel's own colours by itself.
- **Text**: `T`. It follows the phone's text size up to 1.25 (`LARGEST_TEXT`), 1.1 where the room is counted (`TIGHT_TEXT`: tiles, months); a big figure keeps its size and shrinks to fit.
- **Rules come from `@capi/shared`** (#1329): amounts (integer cents until `@capi/shared/money` shows them), days and months (`YYYY-MM-DD` strings, today in Europe/Paris), a transaction row's label and day total. A screen that needs a rule of the web app moves it there, never copies it: [how](../../architecture/codebase.md#shared-rules-1329).
- **Data**: the generated functions, through the queries of `lib/queries.ts` (TanStack Query). No `fetch` in a screen, no figure computed on the phone that the API can give. A file of the phone (a statement, a payslip, a receipt) goes in a form as `filePart(file)` (`lib/pick-files.ts`), never as React Native's `{ uri, name, type }`: the app's `fetch` is Expo's, which refuses that part before anything is sent, and the screen then says the server cannot be reached (#1577; `pick-files.test.ts` holds it against Expo's own code).
- **Privacy**: nothing is logged; no analytics or crash service.

## Components

Look for one here (or in the gallery) before writing one; a new one gets its example in `src/gallery/`.

| For                    | Component                                                                                                                                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A figure               | `BigFigure` with its `FigurePill`, `Amount`; `ChequePaper` under a figure drawn as a cheque (Salaire, an account's card)                                                                                                                                                                               |
| A list                 | `Card`, `Row`, `Disc`, `SectionTitle` (`onOpen`: « Voir › », `count`: how many wait, `end`: its sum or a small key), `SortList` (put in order by hand; `grip="corner"` for a card)                                                                                                                     |
| A share                | `Meter`, `MeterBackdrop`, `SplitBar`, `Legend`; `Hatch` for what is only expected                                                                                                                                                                                                                      |
| A choice               | `ChoiceTiles` (few, short), `ChoiceRows` (longer names), `PillChoice` (a chart's periods)                                                                                                                                                                                                              |
| A form                 | `SwitchRow`, `TileSwitchRow`, `SetRow` (Réglages: a tile, a name, one word), `TextRow`, `SettingRow`, `ValueRow`, `NoteRow` (a note, whole, under its label « Note ») in a card; `Toggle` (the switch alone); `TextField`, `CodeBoxes` on their own                                                    |
| A panel with an amount | `MoneyForm` (an amount, a day, lists), made of `MoneyCard`, `MoneyFigure` (`StepAmount` between − and +), `WithShortcut` (the one key that fills it), `FigureBar` or `SliceBar` (what it means), all three in `PlannedAmount`, and `ChoiceField` ([the model](../three-versions.md#money-panels-1631)) |
| An action              | `Button` (`solid`, `quiet`, `danger`: a full red key), `RoundKey`, `StepDisc` (− or + against a big figure), `TextLink`                                                                                                                                                                                |
| A chart under a finger | `TouchCurve`, `TouchBars`                                                                                                                                                                                                                                                                              |
| Months                 | `MonthBar` (small in a header: `TurnLine`), `MonthPicker`, `YearCalendar`                                                                                                                                                                                                                              |
| Nothing or a failure   | `EmptyState`, `LoadError` (a failed query), `ErrorScreen`                                                                                                                                                                                                                                              |
| Capi's name            | `Wordmark` (a page's own, where the [opening](opening.md) brings its name), `Name` (the drawing alone)                                                                                                                                                                                                 |
| Navigation             | `TabBar`, `NavRow`, `CountBadge`                                                                                                                                                                                                                                                                       |
| A panel                | `Sheet`, `PanelPages`, `KeyboardDock`, `SaveDock` (« Enregistrer », below it « Supprimer », `beside` it « Archiver »: `KeyPair`), `StepDock`                                                                                                                                                           |

- **A panel's route** takes its options from `panelOptions` (`ui/Sheet.tsx`), so its height never changes with its content. **Adding a panel** is its page in `src/app/` and one line in `PANELS` (`nav/panels.ts`: its name, its height when it is not the tallest), at its alphabetical place, which a test checks: two pull requests then never write on the same line (#1427); `src/app/_layout.tsx` reads the table. A page's `back.href` is any address of the app (expo-router's `Href`). `useUnsaved` asks « Abandonner la saisie ? » when something was typed; call the `letGo` it returns before closing after a save.
- **A page inside a panel** is a `PanelPages` page, never a second panel on top.
- **Picking a month**: `askMonth({ …, onPick })` (`ui/ask-month.ts`) opens the `/mois` panel; with `onAll`, it also offers « Toutes les dates », which `MonthBar` shows for a `null` month.
- **The pictures** of `ErrorScreen` (`assets/errors/`) are the web app's, turned into PNG; their licence is beside them.

## Gallery

`/galerie` shows every component, in light or dark as the phone is, with a key for the largest text. It exists in development and in a build made with `EXPO_PUBLIC_GALLERY=1`; elsewhere its address leads to the sign-in or the home screen. It needs no server and no sign-in. One part has its own address, for screenshots: `/galerie/<couleurs|montants|lignes|barres|ordre|boutons|choix|champs|verrou|vides|erreurs|ouverture|courbes|calendrier|navigation|panneaux>`, and its panels `/galerie/fiche`, `/galerie/etapes`, `/galerie/montant` and `/galerie/soldes`. On the phone: `exp://<host>:<port>/--/galerie`.

## Versions

The installed app's identity (production, staging, development), its build profiles, and how an API change stays compatible with an app not updated yet (`X-Capi-App-Contract`, the 426 and « Mets à jour Capi »): [`mobile/builds.md`](builds.md) (#1500).

Expo Go runs one SDK, so the SDK is moved for the whole app at once (#1348). The versions of `react`, `react-native` and the `expo-*` packages are exact and are those of the SDK; never bump one alone. React differs from the web app's: add no dependency on `@capi/ui`, which is made for the browser.

## When Capi gets no answer (#1350)

- **Never an empty page.** While Capi asks who is signed in the opening covers it ([`opening.md`](opening.md)), and after 3 seconds says why it waits. No answer at all ends on the error screen at once, with « Réessayer », which brings the cover back (the first question is not asked again by itself; a server that answers 502 to 504 is).
- **The phone says which it is** (`lib/no-answer.ts`, `lib/use-no-answer.ts`, `expo-network`): no network on the phone is « Hors ligne » and « Vérifie ton Wi-Fi ou ton réseau mobile. »; a network and a silent server is « Capi ne répond pas ». `LoadError` does it for every screen.
- **Tailscale is never named** (#1666): testers do not have it. Until the public go-live (ADR 0010), « Capi ne répond pas » on the owner's phone most often means his is off.
