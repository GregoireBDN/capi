# Phone app (`apps/mobile`)

The Expo app that will replace the web app on the phone (epic #1325, decision in [ADR 0015](../adr/0015-expo-app.md)). Today: the navigation, the whole dashboard and « À faire » (#1333), « Opérations », « Dépenses partagées » and the contacts (#1338), Budget (#1336), Abonnements and « L'année qui vient » (#1337), Patrimoine and « Patrimoine net » (#1339), Réserves (#1342), the Crypto page (#1341), adding an expense, the theme, the ways in and the Face ID lock; the other pages say « Bientôt dans l’app » and open the web app's. The web app stays in service.

## Running it

```bash
pnpm install && pnpm generate
pnpm --filter @capi/mobile start   # then scan the QR code with the iPhone
```

- **Expo Go** (App Store) runs SDK 58, with the same free Expo account on the computer (`npx expo login`) and on the phone.
- It talks to **staging** (demo data, Tailscale on). Another server: `EXPO_PUBLIC_API_URL=https://…`, the web origin, never the API's port.
- `pnpm --filter @capi/mobile exec expo export -p web` builds a browser version, for screenshots only: serve it on an origin that forwards `/api` to the API.

## Folders

| Folder         | What it holds                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`     | The routes (Expo Router): one file per screen, at the web app's address                                                           |
| `src/nav/`     | The tab bar, the page headers, the strip of the server, the pages to come                                                         |
| `src/<area>`   | The parts of a screen (`home` and its `editor`, `add`, `capture`, `auth`, `operations`, `owed`, `budget`, `accounts`, `reserves`) |
| `src/ui/`      | The shared components, all of them in the [gallery](#gallery)                                                                     |
| `src/gallery/` | The gallery's examples, made-up figures only                                                                                      |
| `src/lib/`     | The phone's own services: session, queries, words for a day, theme, haptics                                                       |
| `src/api/`     | The generated client, never edited (`pnpm generate`)                                                                              |

`#/` is `src/`. A folder never imports one that imports it back, and the size limits of the `capi-propre` skill apply (`pnpm arch:check`).

## Navigation

- **Tab bar** (`ui/TabBar.tsx`, wired in `nav/AppTabBar.tsx`): the web's capsule, icons alone: Accueil, Budget, « + », Opérations (« À revoir » count), Menu (« À faire » count). It is the iPhone's own glass on iOS 26. « + » adds an expense and never navigates.
- **Routes**: `(onglets)/` holds the four places. « Menu » is a native stack (`(menu)/`), so its pages keep the bar and go back with the iPhone's edge swipe; a tap on the current tab goes back to its first page, then to its top. Panels (`/ajouter`, `/mois`) are above the tabs, in the root stack.
- **Addresses are the web app's** (`/owed/12`, `/month-review?month=…`), so a notification or a shared link opens the same page in both; `/dashboard` leads to the home screen. Only what the web does not have is the app's own (`/ajouter`, `/mois`, `/galerie`, the [ways in](#signing-in-1332)).
- **`lib/pages.ts`** lists every page, the Menu's tiles and their order; `nav/page-icons.ts` their icons. A page not built yet needs nothing: `(menu)/[...page].tsx` shows `ToCome`. To build one, add its file (`(menu)/subscriptions.tsx`), which then answers instead.
- **A page** is a `Screen` (`nav/Screen.tsx`: room for the bar, pull to read again) starting with `PageHeader`: its picture, its name, the eye. With `back`, the picture wears a « ‹ » and goes back.
- **A long list** is a `ScreenList` (same file): the page's rows are a `FlatList`'s, so only those on screen are drawn, and `onEnd` reads the next page.
- **Modules**: `useModules()` answers from `/api/modules`, read again each time the app or the Menu comes back. A module switched off loses its tiles, its dashboard cards and its accounts in « Soldes »; its address says « Module coupé ». It hides only, never a figure ([modules](modules.md)).
- **Mode discret**: the eye turns on the mode of `@capi/shared/discreet`; every formatter then answers `HIDDEN_AMOUNT`, which `T` draws as a grey pill. The navigators draw their screens anew (`Redraw`), so none keeps an amount written before; a new navigator needs it too. A new formatter goes through `maskAmount`, and an amount is always shown by a `T`.
- **Theme** (Menu › Réglages): drawn at once, then saved on the account like on the web. The theme and the discreet mode are also kept on the phone (`lib/device.ts`, `expo-secure-store`), to be right from the first screen.
- **Server**: a strip across the top names any server but production, « Staging » or « Aperçu 1234 » in green, « Local » in violet (`lib/server.ts`, from the address it talks to).

## Conventions

- **A page behind a guard says where it leads** (`redirectTo` on each `Stack.Protected` of `src/app/_layout.tsx`): left to itself, the router of an iPhone opens the page with the shortest name (« Mot de passe oublié » instead of the sign-in, #1327), while a browser build does not show it.
- **Panels** are the iPhone's own half panel: `presentation: 'formSheet'` on the route, with its grabber. A swipe down closes it; no ✕ and no full screen (#1308). Its page starts with `Sheet` (`src/ui/Sheet.tsx`): without it, react-native-screens moves the page's first scroll view by itself and the content can stay out of sight on a real iPhone, never in a browser.
- **Haptics**: `haptic` of `lib/haptics.ts`, one feel per meaning, never `expo-haptics` directly: `choice` (something chosen), `open` (a panel opens, a step turns), `key` (a small key, a switch), `done`, `refused`. A tap that changes nothing stays silent.
- **Touch**: everything tapped is a `Press`, at least 44 × 44 points, with an `accessibilityLabel` when it has no text.
- **Keyboard**: the phone's own (`decimal-pad` for an amount, read by `typedText` / `typedCents`, never a float). What must stay in reach rides on it with `useKeyboardLift`.
- **Icons**: `lucide-react-native`. A category's comes from its stored name through `categoryIcon`, an account's from `ACCOUNT_ICONS`, the same as on the web.
- **Colours and radii**: `useTheme()`, light and dark; no colour written in a screen. The values are `src/lib/tokens.ts`, generated from [`DESIGN.md`](../../DESIGN.md) by `node scripts/mobile-tokens.mjs --write` and checked by `pnpm lint`. Inside a `Sheet`, `useTheme()` gives the panel's own colours by itself.
- **Text**: `T`. It follows the phone's text size up to 1.25 (`LARGEST_TEXT`), 1.1 where the room is counted (`TIGHT_TEXT`: tiles, months); a big figure keeps its size and shrinks to fit.
- **Rules come from `@capi/shared`** (#1329): amounts (integer cents until `@capi/shared/money` shows them), days and months (`YYYY-MM-DD` strings, today in Europe/Paris), a transaction row's label and day total. A screen that needs a rule of the web app moves it there, never copies it: [how](../architecture/codebase.md#shared-rules-1329).
- **Data**: the generated functions, through the queries of `lib/queries.ts` (TanStack Query). No `fetch` in a screen, no figure computed on the phone that the API can give.
- **Privacy**: nothing is logged; no analytics or crash service.

## Components

Look for one here (or in the gallery) before writing one; a new one gets its example in `src/gallery/`.

| For                    | Component                                                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A figure               | `BigFigure` with its `FigurePill`, `Amount`                                                                                                                |
| A list                 | `Card`, `Row`, `Disc`, `SectionTitle` (`onOpen`: « Voir › », `end`: its sum or a small key), `SortList` (put in order by hand; `grip="corner"` for a card) |
| A share                | `Meter`, `MeterBackdrop`, `SplitBar`, `Legend`; `Hatch` for what is only expected                                                                          |
| A choice               | `ChoiceTiles` (few, short), `ChoiceRows` (longer names), `PillChoice` (a chart's periods)                                                                  |
| A form                 | `SwitchRow`, `TextRow`, `SettingRow`, `ValueRow` in a card; `TextField`, `CodeBoxes` on their own                                                          |
| An action              | `Button` (`solid`, `quiet`, `danger`), `RoundKey`, `TextLink`                                                                                              |
| A chart under a finger | `TouchCurve`, `TouchBars`                                                                                                                                  |
| Months                 | `MonthBar`, `MonthPicker`, `YearCalendar`                                                                                                                  |
| Nothing or a failure   | `EmptyState`, `LoadError` (a failed query), `ErrorScreen`                                                                                                  |
| Navigation             | `TabBar`, `NavTile`, `CountBadge`                                                                                                                          |
| A panel                | `Sheet`, `PanelPages`, `KeyboardDock`, `SaveDock` (« Enregistrer », « Supprimer » below), `StepDock`                                                       |

- **A panel's route** takes its options from `panelOptions` (`ui/Sheet.tsx`), so its height never changes with its content. `useUnsaved` asks « Abandonner la saisie ? » when something was typed; call the `letGo` it returns before closing after a save.
- **A page inside a panel** is a `PanelPages` page, never a second panel on top.
- **Picking a month**: `askMonth({ …, onPick })` (`ui/ask-month.ts`) opens the `/mois` panel; with `onAll`, it also offers « Toutes les dates », which `MonthBar` shows for a `null` month.
- **The pictures** of `ErrorScreen` (`assets/errors/`) are the web app's, turned into PNG; their licence is beside them.

## Adding by hand (#1334)

The « + » opens `/ajouter`, the web panel's three steps as `PanelPages`: the amount with its category, the day with its account, the rest. Everything it knows is one `Draft` (`add/draft.ts`), read with the server's lists by the pure `readEntry` (`add/entry.ts`): what each step still lacks, the card's cap, my part. `add/save.ts` writes it with the calls the web panel makes.

- **Kinds**: the switch over the amount (expense, income, transfer); none when the panel is opened on a category. An expense needs a category; an income may be « Sans catégorie » once that is tapped, with a label; a transfer needs « Vers » and writes both sides when the other account holds transactions.
- **Screens inside the panel** (« Qui a payé ? », « Ma part », « Partager ») are a `Detour`: they replace the steps and go back with « ‹ » or « Valider », never a second panel. « Partager » is the same `ShareFields` as an operation's (`operations/SharePage.tsx`).
- **The receipt** (`add/receipt.ts`) is a photo taken, a photo chosen or a file, 10 MB at most, sent to the vault once the operation exists. A receipt that cannot be filed never undoes the operation: a toast says so.
- **The draft is kept on the phone** (`add/kept-draft.ts`, Keychain) while the panel is open, so an app closed in the middle finds it again (« Brouillon repris · Effacer »). Saving or « Abandonner » forgets it; the receipt is never kept.
- **« À confirmer »** (`/to-confirm`, reached from « À faire », then the `/confirmer` panel): a payment noted on the phone gets its category, « Toujours » for a rule, the account of a card seen for the first time, or is deleted.
- **Left to the web**: the capture key (« Clé de capture », with the assistants, #1347). Entering offline comes with #1353.
- **« Quelqu’un a payé pour moi »** from « Dépenses partagées » is this panel: `paidBy=other` opens it on « Qui a payé ? », `payerId` and `payerName` on that person.

## Dashboard (#1333)

The home screen draws the layout saved by « Personnaliser », the same one as the web app (`/api/dashboard/layout`): a block set on one shows on the other.

- **Blocks** (`src/home/`): Budgets suivis (with the shared budgets), Le mois, Prélèvements, Soldes, Patrimoine, Argent dû, Enveloppes, Placements. Each reads the endpoint its page uses; what it shows of it is a rule of `@capi/shared/dashboard`, shared with the web. A block's title leads to its page (« Voir › »), a row to its account, person or envelope.
- **« Personnaliser »** (`/personnaliser`, the quiet key under the last block): one half panel, one draft, « Enregistrer » saves it whole. A block's settings are the panel's second page (`PanelPages`). A row is moved by holding its grip (`SortList`); VoiceOver moves it by swiping up or down on the grip.
- **« À faire »** (`/todo`): Menu shows its row and its count only while something waits. Each line's words come from `@capi/shared/todos`.
- **Not in the app yet**: the pages the blocks lead to, which say « Bientôt dans l’app » until their ticket.

## Opérations (#1335)

`(onglets)/transactions.tsx`, parts in `src/operations/`. It reads what the web page reads (`/api/transactions`, its sum, the coverage) and computes nothing itself.

- **The search** (month, text, filters, sort, « À revoir ») is `TransactionsSearch` of `@capi/shared/transaction-search`, kept in `operations/search.ts` for the session, so the filters panel and the list share it. The web's own addresses open it filtered (`/transactions?review=true`).
- **Filters** are the `/filtres` half panel; a list to choose from is a second page of the same panel.
- **An operation** is the `/operation?id=…` panel. It keeps one draft and saves it at once with `POST /api/transactions/:id/edit`, built by `fieldChanges` of `@capi/shared/transaction-edit` like the web editor. « Classer » opens it on its categories (`on=category`) and saves on the tap.
- **Its options** (`OptionPages`, `SplitPage`, `SharePage`) change the same draft, `EditDraft` of `@capi/shared/transaction-draft`, saved by `editBody`: a transfer's other account, who shares it, its split (a part's category is the panel's third page). The toast's « Annuler » sends `undoBody`.
- **A swipe to the left** on a row (`SwipeRow`, the owner's choice: one gesture, one way) validates it, opens its categories when it has none, or puts a validated row back « À revoir ». VoiceOver gets it as the row's action.
- **More** (`MorePages`): « Suivre comme abonnement » and « Payé d'avance » (`FollowChoice` of `@capi/shared/subscription-follow`), the envelope that pays it, and a joined receipt, which can only be taken off here.
- **A rule from a correction** (`rule-offer.ts`, `RuleOfferCard`, the `/regle` half panel): after a save that changed the category, the list offers the rule the API suggests; creating it applies it, and the toast's « Annuler » removes it.
- **Money owed on an operation** (#1338): « On me rembourse » / « Je rembourse », named by the way the money goes and shown only when something is open that way, is a page of the same panel (`settle/RepaymentPage`, its row `settle/RepaymentRows`, passed to the options by `app/operation.tsx`: `operations/` never imports `settle/`). A card per person, the one whose bank words match the label open on their lines with the suggestion ticked; a ticked line's amount can be typed to pay a part of it; what the transfer repays already is on top with « Retirer ». The key « Marquer 45 € remboursés » changes the draft only, saved by « Enregistrer » (#435). The rules are the web's (`@capi/shared/repayment-form`). « Je dois à Camille », on an expense paid for him, opens the person's page.
- **Left to their own screens**: a fuel fill (#1345), reading or adding a receipt (#1343), the full rule editor (#1346). Several rows at once is not built: the swipe does its work one row at a time.

## Abonnements (#1337)

`/subscriptions`, `/subscriptions/year` and the panel `/abonnement?id=` (`src/subscriptions/`). Every figure is a rule of `@capi/shared`, shared with the web: `recurring` (groups, sections, schedule texts), `recurring-page` (the total's parts, a row's amount and line, a cancellation's dates, the toasts), `recurring-draft` (the editor's draft and its save), `year-ahead`.

- **The page**: the month's total on a half ring with a tile per section (a tap scrolls to it), the way into « L'année qui vient » (not under `?account=`), then « À traiter » (renewals to decide, detected series with « Tout confirmer »), « Ce qui part » (subscriptions, fixed and variable costs, each row a bar against the page's biggest monthly cost) and « Rangés » (cancelled, ignored). « Relancer la recherche » is a quiet key under the last block; an empty page searches once by itself.
- **The panel** opens on the editor, or with `on=decision` on a yes or no (Confirmer / Ignorer, Garder / Résilier) whose « Tout voir » turns to the editor. The editor's rows open pages of the same panel (`PanelPages`): amount, rhythm, section, category, and « Résilier » (today, after the next charge, another day, a note), which saves at once and is not part of the draft. Every save closes the panel on a toast with « Annuler ».
- **`nav/Gated`** shows the « Bientôt dans l’app » page's module notice when the page's module is off: wrap a built page of a module in it.
- **« Pas suivis »** (`Unfollowed`, the `/pas-suivi` panel): the expenses filed under a subscription category that no item follows, read from `/api/recurring/unfollowed`; one becomes an item, joins one, or is left alone.
- **« Nouvel abonnement » and « Changer d'offre »** (the `/offre` panel, `plan/`, rule `@capi/shared/new-subscription`): « Ajouter un abonnement » at the page's foot, and the editor's « Offre » key with `?id=` (`router.replace`, never a panel on a panel). One paid upfront is declared from its operation, not here.
- **Its mark** (`Mark`, `panel/IconPage`): the brand's logo, an icon or the initial, by `markOf` of `@capi/shared/subscription-mark` like the web. The logos are paths bundled in `brand-paths.gen.ts` (written by `scripts/subscription-logos.mjs`, drawn with `react-native-svg`), never fetched. The pencil on the editor's mark opens « Icône »: suggestions, logos, icons, one search; the choice is part of the draft.
- **« Partager »** (`panel/SharePage`): a person and half or an amount of each charge, saved at once, for a confirmed item when « Dépenses partagées » is on.
- **The proof of a cancellation** (#948): « Résilier » takes a photo or a file (`add/ReceiptRow`), filed in the vault once the end is saved (`fileProof`); the cancellation stands if the file is refused. Reading or removing a kept proof is Documents (#1343).
- **« Mettre de côté »** on the year page (`SetAside`, rule `@capi/shared/set-aside`): what the year makes a month and what « Grosses échéances » holds; while something is missing its key opens **`/mettre-de-cote`**, a half panel with the amount to add now already typed, on the account with the most « libre », a row per account. The envelope is created the first time, with the year as its target and the year's last day as its due day, then topped up; the toast's « Annuler » takes it back.
- **Left to other screens**: a credit left on a new subscription and the recurring incomes (Salaire).

## Dépenses partagées (#1338)

`(menu)/owed/`, parts in `src/owed/`. It reads what the web pages read (`/api/owed`, `/api/contacts/:id/owed`, its `pay-ahead`) and every figure is a rule shared with the web: `@capi/shared/owed` (a person's line), `/owed-ledger` (« Les comptes ») and `/transfer-recap` (the transfer to make).

- **The list** (`/owed`): a card per person, their signed figure (green they owe, orange the owner owes, « ✓ 0 € » even), their charges to come under the name; the people all settled below.
- **A person** (`/owed/<id>`): the blue card of the picture sent to them (`Summary`: the refund's total, the day it covers up to, who pays whom), « Les comptes » by month (`Ledger`), « Chaque mois » (`Monthly`: a tap opens Abonnements, or offers to stop a charge they pay) and « Régler d’avance » (`Automatic`).
- **A person's disc** is `PersonDisc`, everywhere a contact shows: their photo when they have one (found by name, read once per change), else their initials on the colour `contactTone` gives them, the web's own.
- **One line of « Les comptes »** opens `/part`, a half panel (parts in `src/settle/`, which may read `owed`, `add` and `operations`; `owed` never reads it). A shared expense (`?contactId&id`): who owes what is left, then « Virement reçu » (« Virement fait » for what the owner owes: his transfers since a week before the expense with room left, a tap marks it repaid), « Réglé autrement » (amount, note, day) and letting it go (« Je lui laisse », how much); what was repaid or let go under them, with « Retirer » and « Réclamer ». Shared with a linked person: « D’accord » or « Contester », or the title they read. What a linked person noted and is not on an expense yet (`?contactId&claim`): the likeliest expense, « Une autre », « D’accord », « Contester ». Its forms are pages of the same panel. Every change goes through `useAct`: the panel closes, the pages read again, the toast offers « Annuler » when the change can be taken back. The words follow the owner's choice of #1261: « marqués remboursés » and « Retirer », never « lier ». What the panel says and which transfers can repay an item are `@capi/shared/owed-item`, the web's own.
- **« Voir le remboursement »**, the white key of the blue card, opens `/remboursement`, a half panel (`settle/RefundPage`): the thread of the periods, « Avant décembre », « En décembre », « Le 5 janv. », each with its sum, folded until tapped; the charges to come are ticked to be settled ahead or not. The three sums add up to the card's figure (`transferRecap`, `refundParts`). Once they sent money, « Déjà viré ? » is a page of the same panel (`AdvancePage`): their transfer or « Réglé autrement » pays the ticked charges ahead, taken back from its toast. **At the end of the panel**, « Partager l’image » then the picture under it (`settle/SharePicture`, `RecapPicture`): the same blocks as the web's canvas (`@capi/shared/recap-layout`), drawn as a view, always light, first person (« Camille → Moi »), its amounts in full even in « Mode discret ». The key takes a picture of that view (`react-native-view-shot`) and hands the file to the phone's share sheet (`expo-sharing`): nothing is sent by Capi. A browser build shows the picture without the key.
- **Linked contacts** (#561, #580, `owed/Linked.tsx`): under a person's page, « Relié à Alex » or « En attente de … » with « Délier » (asked first) / « Annuler », or the quiet key « Relier à son compte Capi », which opens `/relier`, a half panel with their email (`settle/LinkPages`); the answer never says whether the email has an account. Someone's request is a card on top of the list, « Non » or « Accepter », which opens `/relier?request=` on « Alex, c’est qui ? »: one of his contacts not linked yet, or a new one. Under the blue card of a linked person who owes, « Demander » opens `/demander`: what they still owe, then « Envoyer » (never an amount); then « Demandé hier » for 7 days (`askedWhen`, `@capi/shared/owed-item`).
- **Contacts** (#1245, #1227): the quiet key « Contacts » under the list opens `/owed/contacts` (the web's Réglages › Contacts): every contact with where they stand, the archived ones under their title, « Ajouter un contact ». A row, or « Modifier le contact » under a person's page, opens `/contact?id=`, a half panel (`settle/ContactPage`): the photo over the name, one row per word of their bank labels and the row that adds one, « Enregistrer », then « Archiver » / « Rétablir » and « Supprimer » (asked first; refused in words for a contact with a history). The disc offers the camera or the library; the phone cuts the square, then `settle/contact-photo.ts` shrinks it to a 256 px JPEG under the API's 48 KB (`expo-image-manipulator`), sent as a `data:` address. `PersonDisc` takes the editor's own `photo`. `wordsToSave` is `@capi/shared/people`.
- **Left to another ticket**: a fuel month not shared out yet comes with #1345.

## Budget (#1336)

`(onglets)/budget.tsx`, parts in `src/budget/`. It reads what the web page reads (`/api/budgets`, its history, the fixed charges, the envelopes' month, the shared budgets) and computes nothing: every figure and every sentence is a rule of `@capi/shared/budget` and `@capi/shared/budget-plan`, the web page's own.

- **The page**, in the web's order: the big figure and its bar (`Summary`, `TalkBar`), « Dépenses prévues » (`Lines`, the envelopes' lines), « Fixes », a section per shared budget (`Shared`), « Revenus prévus » and « À épargner », « Hors budget » in one row. The month is kept for the session (`budget/month.ts`), never past the current one. The app has no « ⋮ »: « Proposer les objectifs » and « Proposer les revenus » are quiet keys under the last block.
- **One panel for a plan**, `/prevoir` (`budget/open.ts` builds its address): a budget opens on its months and its three actions (`LinePage`), then its form (`PlanForm`), then the month it starts; a new one starts on its category. They are pages of the same panel (`PanelPages`), one draft (`use-plan.ts`), one save.
- **`/proposer`** (the owner's « Avant puis après », 2026-12-24) lists the prepared targets or incomes as rows to tick, each with the amount in effect in grey, an arrow and the proposed one in bold: no bar, no detail, nothing to type (an amount is adjusted on its line afterwards); it saves the ticked ones. **`/hors-budget`** (« Liste simple », same day) shows what was spent outside any budget as a big figure, then rows in whole euros that all look alike; a row opens Opérations filtered, and one key « Fixer un objectif » under the list replaces the panel by `/prevoir` on the choice of a category.
- **A small phone** (360 points wide or less, `NARROW`) drops what does not fit: the target beside what is left, the day of an income, the discs of the panels' lists, the word of « + Ajouter ».
- **« Budget à deux »** (#1267, the owner's « Grand chiffre et une barre »): a shared section's title opens the budget's page, `(menu)/shared-budgets/[id]` (`SharedBudget`): what is left for both, the two-colour bar, each one's total, the lines, « Quitter le budget commun ». It stays under Budget in the tab bar. A row opens `/ligne-commune`, one panel of pages (`PanelPages`): the line (`SharedLinePage`: each member's part, the other's operations only when shared, « Tes catégories », « Montrer mes opérations à … »), its categories, its form (`SharedLineForm`: the badge with its pencil and the name beside it, the target as the big figure) and the icons. « Supprimer » stops the line from the month shown on, for both, once confirmed. « Budget commun » under the last block starts one with a linked contact (`/budget-commun`). Its saves are in `budget/shared-queries.ts`.
- **Not built yet**: an envelope's month.

## Crypto (#1341)

`(menu)/crypto.tsx`, parts in `src/crypto/`. It reads what the web page reads (`/api/crypto/portfolio`, the dashboard's history for the month ends) and computes nothing: every figure and sentence is a rule of `@capi/shared`, the web page's own: `crypto-format` (exact decimal quantities and prices, written as text by hand: Hermes would read a numeric string as a float), `crypto-colors`, `crypto-portfolio` (the split, the curve, an asset's card, how fresh an account is, « Actualiser »).

- **The page**, in the web's order: the card in the largest coin's colours (`Hero`: the value, what the coins gained since bought, the logos, the split, the month ends as a `TouchCurve` whose finger moves the big figure), « 6 mois · 1 an · 2 ans », a card per asset filled as far as its share (`AssetCard`; a tap unfolds the accounts holding it, then « Investi », « Résultat », « Cours »), the euros waiting, then « Où sont mes cryptos » (`Accounts`). A row opens the account's address.
- **Stored first, live second** (#381, `live.ts`): the stored values show at once, then `refreshPortfolio('auto')` asks what is due, at most every 30 seconds, silently. « Actualiser » is a quiet key under the last block, offered when prices or a wallet can be read; a pull reads the stored values again.
- **Logos** (`CoinLogo`): the coin's own, bundled as text in `coin-logos.gen.ts` (written by `scripts/coin-logos.mjs` with the web's copies, drawn with `react-native-svg`), never fetched; else its sign or ticker on its colour.
- **Its way in** is the crypto row of Patrimoine (#1339), like on the web.
- **A crypto account's page** (`/accounts/<id>`, `crypto/AccountPage.tsx`, shown by `(menu)/accounts/[accountId].tsx`): the web's order and figures, read from `/api/accounts/:id/holdings` and the account's performance, every word a rule of `@capi/shared/crypto-account`, `crypto-wallet-sync` and `invested`.
  - The value on the page with its change since the value before (`AccountValue`); under it, a wallet says how fresh its balances are and each chain not read (`WalletStatusLines`), a platform or typed lines say stale or missing prices.
  - What it is made of (`AccountResult`): « Investi », « Résultat », « Sur 1 an », « Plus-value réalisée », where the invested amount comes from; a cost not known yet is one sentence.
  - « Avoirs » (`AccountHoldings`): a wallet has one row per asset that unfolds its chains, its price and its cost; a platform or typed lines have one row per line, then « Prix de revient » per asset and the euros waiting.
  - « Évolution » (`AccountEvolution`): one value per day then today's, a finger reads a day's value and what was invested then; « 6 mois · 1 an · Tout » when the history is long enough. The web's second line (invested) is words here, not a second curve.
  - Stored first, live second like the Crypto page (`useHoldingsLive`); « Actualiser » reads a wallet's chains when the server syncs them, the prices otherwise.
  - « À préciser » (#373, `AccountMore.tsx`): one question per movement the app can't explain, whole, never cut; a tap opens the half panel `/preciser?account=&id=` (`PendingPanel`: what happened, then the other side or the cost, saved at once with « Annuler » in its toast); « Réponses données » opens the same panel without `id`, each answer with « Annuler ». Words and answers: `@capi/shared/crypto-pending`.
  - « Plus d'informations » › « Mouvements » (#296): the half panel `/mouvements?account=` (`MovementsPanel`), newest first; a movement to link turns to the choice of its account, a page of the same panel. Rules: `@capi/shared/investment-movements`.
  - A line typed by hand (#323): a tap opens the half panel `/avoir?account=&id=` (`HoldingForm`), « Ajouter un avoir » the same without `id`: the asset's search alone on its page, then the quantity and what was paid, then the sub-account, a price typed by hand when none is fetched, a note; each field has its name above it. Steps and checks: `@capi/shared/crypto-holding-form`. On a wallet, whose balances are read on the chain, a line typed before only has « Supprimer ».
  - « Ajouter des cryptos » under Crypto (#295): the half panel `/crypto-ajout` (`AddPanel`), one decision per page: a platform (its lines are typed in the app), a wallet then its public keys, or a manual account whose first line is typed next in `/avoir`. « Changer de source » under a manual account's page opens the same panel with `?account=` (#207), refused while the account holds lines.
  - A wallet's « Plus d'informations »: « Clés publiques » opens `/cles?account=` (`KeysPanel`: the list, a page per key with the key whole, what it reads, « Synchro hors connexion » and « Retirer la clé » unless it is the last, an xpub's address type, « Ajouter une clé »); « Jetons », shown when a key is read on EVM chains, opens `/jetons?account=` (`TokensPanel`: each with « Ne plus lire », « Ajouter un jeton » by its name or its contract). One key's fields are `KeyFields`: a private key or a recovery phrase is refused as it is typed, before anything is sent. Rules: `@capi/shared/crypto-sources`, `crypto-wallet-keys`.
  - A wallet the server does not read on its chains takes lines typed by hand, like a manual account.
- **Stays on the web**: importing an exchange's export (a file's columns and unknown tickers to match) and Ledger Live's history; « Importer un export sur le web » under a Binance or Coinbase account opens it. A key is not copied to the clipboard (the app has no clipboard module): it shows whole and can be selected.

## Patrimoine (#1339)

`/accounts` and `/net-worth` (`(menu)/accounts/`, `(menu)/net-worth.tsx`, parts in `src/accounts/`). They read what the web pages read (`/api/accounts`, the investments' summary, the dashboard's overview and history) and every figure is a rule shared with the web: `@capi/shared/accounts` (a row of the list, the crypto accounts as one row, « à mettre à jour ») and `@capi/shared/net-worth` (the month ends shown, the change over a month, the squares, the breakdown).

- **Patrimoine** (`/accounts`): « Liquidités » with its total, « Investissements » with their value, the result's rate in a ring and the result under it, « Archivés ». An account is a card (`AccountLine`): its value, and under it its rate in the gain's colour or the day of a value to update in amber. The crypto accounts are one row, which opens Crypto. « ◌ 3 » at the end of the investments' title (the accounts left out of the result) says its words in a toast.
- **« Patrimoine net »** (`/net-worth`, the quiet key under Patrimoine: the web reaches it from the year's review, which the app does not have yet): the month's ‹ › (`MonthBar`), the month end's figure with its change over a month, the squares of what it is made of (`WorthSquares`), the curve (a finger along it picks the month, which stays picked), « 6 mois · 12 mois · Tout » kept in the address like on the web (`?period=6m`), then « Répartition », a card per account: a cash account opens its operations, an investment its page.
- **An account's page** (`/accounts/<id>`, `(menu)/accounts/[accountId].tsx`): one part per kind, the rules in `@capi/shared/account-page`. An investment account still says « Bientôt dans l'app » (#1340); a crypto account's page is in [Crypto](#crypto-1341). An archived account only shows: no key adds to it.
  - A checking or savings account (`CashPage`): the balance with, beside it, its gain since the curve's first month end and the day it is up to; the warning of a statement to import; the month ends as a curve a finger reads (the figure follows the finger); the month's money in and out (the dashboard's `FlowBar`); the 8 latest operations by day (`Latest`, the rows of Opérations: a tap opens the operation's panel); « Plus d'informations »: « Relevés » (amber while an import waits or a gap shows) and « Abonnements », each a way to its page filtered on the account; then the quiet keys « Importer un relevé » and « Ajouter une opération ».
  - A meal-voucher card (`VoucherPage`): « Ajouter un paiement », « Ajouter un crédit » (an income in « Titres-restaurant »), the balance and its day, the 5 latest operations.
  - A gift card (`GiftCardPage`): what is left, « sur 200 € », the bar that empties, its last day (amber in its last month, « Fermée » once archived), « Un achat », its purchases.
  - « Solde seul » (`BalanceOnlyPage`): the balance, its day (amber with a clock once due), the change since the balance before, the typed balances as a curve from two.
- **The add panel opened on an account**: `addOn(accountId, kind, categoryId)` of `accounts/open.ts` pushes `/ajouter?accountId=&kind=`; the draft starts on that account and kind, always a new entry.
- **A row's actions** (open, validate, file, back to « À revoir ») live in `operations/row-actions.ts`, for Opérations and an account's latest operations.
- **An account's typed values** (`/solde?account=`, a half panel; rules and words in `@capi/shared/account-values`): the amount, its day (the add panel's week card) and a note, saved as the account's value at the end of that day. `&date=` opens the value of that day to correct (it keeps its day; only a typed one can be deleted, after the iPhone's question), `&liste=1` opens their history first, newest first, whose rows and « Ajouter » turn to the form, a page of the same panel with its ‹. A « Solde seul » balance has a « + / − » key (an overdraft). Opened by « Mettre à jour le solde » and « Historique des soldes » (« Solde seul »), « Corriger le solde » and « Historique des valeurs » (meal-voucher card), « Soldes de relevés » in a bank account's « Plus d'informations » (`ValuesRow`). An archived account's history only shows.
- **« Mes soldes »** (`/soldes`, a half panel, #775): every « Solde seul » account, its last balance under its name and a field for today's; only the fields typed are saved, and one that fails leaves the others saved. Opened by the quiet key « Mes soldes » under Patrimoine (shown with at least one such account) and by `/accounts?soldes=1` (« À faire »), which opens it once and then leaves the address.
- **An account's half panel** (`/compte`, #1276; rules in `@capi/shared/account-form` and `account-deletion`): « Ajouter un compte » under Patrimoine opens « Quel compte ? », one key a line (« Au quotidien », « Placements »; the kinds of a module off leave), then the form: a card filled with the type's colour (darkened so white text keeps 4.5:1) with the name, the bank and what a new account starts from typed big on it, and a white card of the rows the type asks (« Importer ses relevés », an investment's date and invested amount, a gift card's « Expire le »). `/compte?id=` (« Modifier le compte » at the foot of an account's page) edits it, and « Archiver » / « Réactiver » and « Supprimer » are pages of the same panel. Deleting lists what goes and asks for the account's name; the API wants a sign-in of the last 5 minutes, so an older session is told « reconnecte-toi » with a key that signs out (the app has no other way to prove who holds the phone yet).
- **Not in the app** (#1339 closes with them listed): a crypto account is made from Crypto (#1341); an investment account is edited on the web until its page exists (#1340); a first balance below zero is typed after the account is made (« Mettre à jour le solde »); pasting a history of values and the invested amount of a value (#1340); an account's envelopes (#1342).

## Réserves (#1342)

`/reserves` (`(menu)/reserves.tsx`, parts in `src/reserves/`). It reads the plan the web page reads (`/api/reserves`) and computes nothing: what the page says of a reserve is `@capi/shared/reserves`, the web's own ([the plan's rules](envelopes.md)).

- **The page**: « De côté » as the big figure with « chaque mois +600 € › » beside it (`Head`), a card per reserve in the plan's order (`Lane`: its part of the month, its icon as far as it holds towards its flag, « held / target », the month it arrives), « Nouvelle réserve », then the cushion in months of expenses (`Cushion`), which opens its envelope, or « Matelas · Choisir ». The app has no « ⋮ »: « Changer de matelas » is a quiet key under the last block.
- **The order** is changed on the page: a card held by its grip moves (`SortList`, the page stops scrolling meanwhile with `Screen`'s `still`); it shows at once, the moves are sent one after the other and only the last answer is kept (`moveReserves`). A reserve without a target has no grip and stays last.
- **`/chaque-mois`**, one half panel: the month's amount (− / + by 50 €, « Mois dernier · 900 € » clears the owner's), then a row per reserve; a row turns to that reserve's part, a page of the same panel (− / + by 10 €, « Automatique », « Voir l’enveloppe »). A reserve's card opens it straight on its part (`?reserve=`). Each amount is saved on its own.
- **`/matelas`**, a half panel: which reserve is the cushion, or a new one of three months of expenses, which then opens.
- **An envelope's page** `/envelopes/<id>` (`(menu)/envelopes/[envelopeId].tsx`, parts in `src/envelopes/`), opened by « Voir l’enveloppe » and by the cushion: its tile in its colour, « Payé et de côté » over its target as a ring and a bar (`Hero`; the figures are `@capi/shared/envelopes`, the web's own), what to put aside each month, « Ajouter » and « Retirer », then « Où est l’argent », a row per account. « Modifier » is a quiet key under the last block.
- **`/de-cote?id=&mode=add|withdraw`**, a half panel: an amount on the account chosen by itself (the most « libre » to add, the most held to withdraw), « Tout », a row per account with what can be taken there. More than that is refused in words (« Au plus … »), never cut as it is typed. No balance moves.
- **`/enveloppe?id=`**, a half panel saved at once (`envelopes/editor-draft.ts`): the big badge with its pencil and the name beside it, the colour swatches (`@capi/shared/palette`, the categories' own), « Montant visé » unless the envelope has an estimate, then « Pour le » (3 mois, 6 mois, 1 an, the iPhone's calendar, « Sans échéance »), « Paie pour » (categories to tick) and the icons as pages of the same panel; « Archiver » / « Restaurer », and « Supprimer » after a question, which goes back to Réserves.
- **`/nouvelle-enveloppe`**, a half panel whose pages are the web's six steps (`@capi/shared/envelope-steps`: the steps, why one cannot be left, what a due day means each month; state in `envelopes/create/use-new-envelope.ts`): « Pour quoi ? » (a template, which goes on by itself), « Son nom » with every icon, « Un objectif ? », « Pour quand ? » (skipped without a target), « Déjà de côté ? » (one amount from an account's « libre »), « C’est bon ? » whose lines go back to their step. The step bar (`StepDock`) narrows its steps when six do not fit. Once created, its page opens. `?account=` puts that account first. Opened by « Nouvelle réserve » and « Autre réserve ».
- **The estimate** (#940, rules in `@capi/shared/estimate`, the web's own): on the page, « Estimation » is a card per line, largest first, tinted from the left as far as what is paid, the margin hatched last, then « Une ligne » (`envelopes/Estimate.tsx`). **`/ligne-estimation?id=&index=`**, a half panel: the badge, the name, the amount between − / + by 10 €, « Déjà payé » (✕ stops counting an expense; « Une dépense payée » turns to a page where a recent expense is searched and picked, saved at once), « Supprimer »; without `index` it adds a line. **`/marge?id=`**: − / + by 5 % up to 50 %. An envelope without an estimate has the quiet key « Détailler le budget ».
- **An account's envelopes** (#428, `envelopes/AccountEnvelopes.tsx`, rules in `@capi/shared/account-envelopes`), on a checking or savings account's page while the module is on: the warning « Solde sous vos enveloppes » with « Choisir quoi réduire », a card per envelope with its share of the balance as a bar (it opens the envelope), « Libre » last, the keys « Déplacer » and « Nouvelle », then « Clé de répartition » with « Modifier la clé ». An archived account only shows. Three half panels, each on `?account=`: **`/deplacer`** (« De », « Vers », an amount, « Tout »; `?from=` picks where it leaves), **`/cle`** (each envelope's share of a saving, − / + by 5 %, with what it takes of 300 €) and **`/reduire`** (exactly what is missing, taken − / + by 10 € from the envelopes picked; « Réduire » only then). Their lines are `envelopes/StepRow.tsx`.
- **« À ranger »** (#428, `envelopes/Offers.tsx`, rules in `@capi/shared/offers`, the web's own), under the big figure while there is something to offer: a white row per saving arrived, transfer out or expense (its disc says which), three then « Voir les … autres ». A row opens **`/ranger?id=<transaction>`**, a half panel: the amount on a bar cut by envelope, a line per envelope set by − / + (ten euros a step, never past what is left or what the envelope holds; + on an envelope left out takes all it can), « Libre » last, « Ranger » and « Non, laisser ». A saving opens on the account's split key and goes to any envelope; money out comes from one envelope holding money there. Nothing is attached without « Ranger ».
- **Not in the app** (#1342 closes with them listed): an amount typed to the cent in « Ranger » (the keys step by ten euros); « À ranger » above the operations to review (it is on Réserves); « Plus tard » on the warning of an account under its envelopes.

## Gallery

`/galerie` shows every component, in light or dark as the phone is, with a key for the largest text. It exists in development and in a build made with `EXPO_PUBLIC_GALLERY=1`; elsewhere its address leads to the sign-in or the home screen. It needs no server and no sign-in. One part has its own address, for screenshots: `/galerie/<couleurs|montants|lignes|barres|ordre|boutons|choix|champs|verrou|vides|erreurs|courbes|calendrier|navigation|panneaux>`, and its two panels `/galerie/fiche` and `/galerie/etapes`. On the phone: `exp://<host>:<port>/--/galerie`.

## Session

The app uses the web app's cookies, unchanged. `lib/session-fetch.ts` is the client's `fetch`:

- it gives up after 10 seconds;
- a 401 renews the session once, shared by the requests refused together, then sends the request again;
- only a 401 of the renewal means signed out. No answer or a server error shows « Capi ne répond pas », never the sign-in screen (#292).

Every failure reaches the screens as an `ApiError` with its `status` (0: no answer). `saveFailure` turns it into the panel's words: no answer, data locked (423), or the error's number. A write with a `key` goes through `sendAgain`, twice more when it got no answer.

**Where the cookies live** (#1332): in the iPhone's Keychain, not in the system's cookie file, which is plain in the app's folder and in the phone's backups. `lib/cookie-jar.ts` writes the `cookie` header and keeps what each `set-cookie` says (session, renewal, data key); `lib/device.ts` stores them, one entry per server, under `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: encrypted by the phone, never in a backup nor on another phone. The browser build leaves them to the browser.

## Signing in (#1332)

The same routes as the web app; passkeys come with #1351, Apple with #897. Screens in `src/app/`, their parts in `src/auth/`.

| Screen          | What it does                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/connexion`    | Email and password, Google when the server has it, « Compte démo » off production; then the second step (email code, authenticator, recovery code) |
| `/oubli`        | Asks for the reset link, which opens in the browser                                                                                                |
| `/inscription`  | The invitation's link or code pasted, then name and password. A tap on the link in the email opens the web app until the app owns Capi's links     |
| `/verification` | An account whose email is not verified waits here; it asks again every 4 seconds and moves on by itself                                            |
| `/bienvenue`    | After a sign-up only: « De quoi as-tu besoin ? » (modules), then a first account or statement                                                      |
| `/ouvrir`       | A session without its [data key](data-key.md): the password opens it, without signing out                                                          |

- **Proof of work** (#567): solved on the phone in plain JavaScript (`lib/proof-of-work.ts`), in short slices so the screen stays alive; asked after a wrong try, and searched while a form that always needs one is filled.
- **Google** opens in the system's sign-in window, then the password opens the data key (ADR 0012). The trip is bound to the app that began it: [how](auth-and-sessions.md#sign-in-with-google-896-adr-0012). Only a server with a Google client shows the button, so neither staging nor a preview does.
- **`/ouvrir`** opens by itself once after the app starts locked; closed, it waits in Menu › Réglages › Sécurité.
- The recovery key and new terms to accept are still shown by the web app only (#1347).

**Face ID** (`auth/LockGate.tsx`): asked when Capi opens with a session and after a minute away (`lib/lock.ts`), over whatever was open, panels and drafts included. The phone's code stands in for Face ID; a phone without a code is not locked. On by default, off in Réglages › Sécurité after Face ID passes. In the app switcher iOS shows Capi blurred. In Expo Go the phone may ask for its code instead of Face ID: only the installed app (#1349) carries Capi's own permission text.

**Signing out** ends the session on the server, empties the Keychain entry and everything read, and puts the theme, the discreet mode and the lock back to their first state. Without network the phone forgets the session all the same; the server's ends after 30 days unused, or from Réglages › Sécurité on the web.

### What a lost phone exposes

- **Phone locked**: nothing. The Keychain entry and the app's folder are encrypted by the phone's code.
- **Phone unlocked, in someone's hands**: Capi asks for Face ID or the phone's code. Within a minute of the last use it opens where it was. The lock is a screen, not encryption: the cookies are not tied to Face ID.
- **Phone unlocked and broken into** (jailbreak, forensic tool): the session and the data key's cookie can be read, so the account's data too, until the session is ended.
- **What to do**: Réglages › Sécurité on the web, sign that device out; its cookies stop working at once. Nothing else of the account is stored on the phone: figures are held in memory only, but for the one entry being typed in the add panel (#1334), kept in the Keychain until it is saved or dropped, and forgotten on sign-out.
- **Deleting the app does not empty the Keychain** (iOS keeps it): sign out before giving the phone away, or erase the phone.

## Versions

Expo Go runs one SDK, so the SDK is moved for the whole app at once (#1348). The versions of `react`, `react-native` and the `expo-*` packages are exact and are those of the SDK; never bump one alone. React differs from the web app's: add no dependency on `@capi/ui`, which is made for the browser.

## Tests

- `pnpm --filter @capi/mobile test`: the plain logic, in Node (`src/**/*.test.ts`, no React Native).
- **iPhone screenshots** (#1327, `mobile-ios.yml`): the app is built for iOS and played on a simulator, against its own API with demo data. An app that does not build, crashes at start or loses a screen fails the check. The run's summary links one page with every screenshot, light and dark. **No pull request waits for it** (#1398, it takes 30 minutes and more on a free Mac): it runs after the merge, on every push to `main` that changes `apps/mobile/`, and a failure there opens one issue (label `captures`, the same one while it stays open). A pull request gets it only when asked, by putting the label `captures` on it: do so when a screen must be seen before the merge. GitHub sometimes has no Mac free: the job is then cancelled after 15 minutes without a single step, and only needs to be run again.
- A pull request that changes `apps/mobile/` gets the `visuel` label: the owner tries it on his iPhone before the merge, with his computer off. Its app is published for Expo Go with a QR code on the pull request, and talks to the pull request's own preview, with fresh demo data ([mobile previews](../runbooks/mobile-previews.md), #1328). Once merged, main's app is published on the channel `staging`, which never goes away and talks to staging: one QR code that always opens the latest app ([staging's app](../runbooks/mobile-previews.md#stagings-app-always-there)).

### Adding a screen to the screenshots

A flow is a file of `apps/mobile/e2e/flows/` ([Maestro](https://docs.maestro.dev)): it starts with `runFlow: sign-in.yaml`, goes to the screen by what is written on it (a text or an `accessibilityLabel`, the whole of it) and ends each stop with `takeScreenshot: <screen>-<n>-<what>`. Wait with `extendedWaitUntil`, never a fixed pause. Each flow is played in light then dark mode by itself. A new part of the [gallery](#gallery) is a few lines in `galerie.yaml`.

The scripts of `apps/mobile/e2e/` are what the workflow runs, and run on any Mac with Xcode, an iOS simulator, Homebrew's `postgresql@17` and Maestro. The app is a release build with its JavaScript inside, not Expo Go. Its native part is kept in a cache under Expo's fingerprint, so only a change of a native module or of `app.json` pays for a full Xcode build (15 minutes). A pull request reads only the cache that `main` left: a run on `main` is never cancelled by the next merge, and « Run workflow » on `main` builds it again when GitHub had no Mac for it. A cloud session, which cannot download an artifact, gets the pictures out of the run's log with `e2e/read-captures.mjs`.
