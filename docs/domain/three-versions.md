# Three versions of every screen

The owner's rule (2026-12-27, his words: « pour chaque nouvelle fonctionnalité et pour chaque élément qu'on modifie, il faut à la fois regarder le web responsive et l'application Expo pour que tout soit relativement aligné et qu'on perde pas des fonctionnalités »). Capi is seen in three places, and a change is never thought out for one of them alone:

| Version               | Where it lives | Who uses it                                                              |
| --------------------- | -------------- | ------------------------------------------------------------------------ |
| The Expo app          | `apps/mobile`  | The owner's iPhone ([`mobile-app.md`](mobile-app.md))                    |
| The web on a phone    | `apps/web`     | Invited friends, any phone without the app, the installed PWA            |
| The web on a computer | `apps/web`     | Everyone at a desk ([`web-shell.md`](web-shell.md), wide pages, sidebar) |

## The rule

- **Every new feature and every changed element is looked at in the three versions**, a design as much as a fix: what it becomes in the Expo app, in the web on a phone and in the web on a computer.
- **Aligned, not identical.** The same features, the same words, the same order, the same figures (always the API's) and the same design choice. Each version keeps the shape its screen calls for: a native panel in the app, a sheet on the web phone, a wide page or a dialog on a computer.
- **No feature lost.** What one version can do, the other two can do. A change never removes from one version what it leaves in another, and a feature never ships in one version with nobody having decided what the others get.
- **Only the web's phone pages changed is not done.** The responsive web is brought up to date as well as the Expo app, and the other way round.

## What may differ

Only what is written down:

- **Web only**: the admin page, the legal pages and the public sign-up links ([ADR 0015](../adr/0015-expo-app.md), decision 4).
- **Web only until Sign in with Apple (#897)**: signing in with Google and linking it (#1666): Apple's guideline 4.8 wants an equivalent login beside it in an app ([session](mobile/session.md#signing-in-1332)).
- **Web only, the message that offers the iPhone app** (#1850): a link on an iPhone, a QR code on a computer; whoever is in the app has it ([announcements](announcements.md)).
- **On an iPhone only** (web and app), the invitation to « Saisie automatique » (#1866): the payments note themselves only there ([announcements](announcements.md#saisie-automatique-by-itself-1866)).
- **App only**: what needs the phone itself, such as the Face ID lock and haptics ([`mobile/session.md`](mobile/session.md)), a tester's bubble after a screenshot ([`feedback.md`](feedback.md)), and a document shared to Capi from another app ([`mobile/filing.md`](mobile/filing.md), #1640): Safari gives a web app no way to receive one.
- **Not built yet in the app**: a page that says « Bientôt dans l’app » opens the web's; it is a gap to close, not a choice.
- **« À faire »** (#1868): one task at a time on a phone (web and app), all of them on a numbered path on a computer, the one in front open. In the app a card seen for the first time has its account chosen in the payment's panel ([À faire](todo.md)).

A new difference is the owner's choice, asked by decision card, then written here and in the screen's file.

## The top of a panel (#1707)

The owner's « En haut à gauche » (2026-12-29, after « les boutons retour, ils sont pas au même endroit […] quand on peut éditer un icône, comment on fait pour faire le retour ? »), the same in the three versions:

- **‹ is at the top left of every panel**, at the same place to the pixel, a round white key. It goes to the page above in the same panel, never further: from « Icône » to the line, from the line to its envelope.
- **The title is in the middle.** A panel on the money card has none: its card says what it is.
- **A panel opened straight from a page has no ‹**: it slides down on a phone, and has its ✕ at the top right on a computer, also beside a ‹.
- **What can be changed about a thing**: its icon in the middle, on the card's edge, with a blue pencil that opens the icons as a page; its name on a line « Nom » under the card. So a pencil never takes the place of the ‹.
- Drawn by `PanelTop` (`apps/mobile/src/ui/PanelTop.tsx`), and by `SheetBar` and `PanelCorners` of `@capi/ui`. Two tests refuse a ‹ drawn by hand (`panel-top.test.ts`, `panel-back.test.ts`).

## Money panels (#1631)

The owner's « La pastille » (2026-12-29), the one model of every panel that takes an amount, the same in the three versions:

- **One white card says what it is**: the thing's icon as a big round badge in its full colour on the card's top edge (an account's type, a line's ticker, an envelope), its name, the gesture in two or three words when the key is not already the verb (« Nouvelle valeur »), the amount as the big figure with its « € », a blue « + » or « − » before it when the panel adds or takes, then what is known, a line each: a few words on the left, the figure on the right (« Valeur du PEA · 14 285 € », « Gagné · 485 € » in green, « Perdu » in grey, never red).
- **What can be chosen is never in the card**: under it, a label then a real field with its icon and a ⌄ (« Versé jusqu’au », « Versé par »); while nothing is chosen, the field says in muted words what to choose (« Action ou fonds »), never « Non précisée ». It opens its page in the same panel, a calendar or a list, and the choice goes back. The panel keeps its height. The calendar is the same `DayGrid` in the three versions (#1655, [how it looks](web-mobile-layout.md)).
- **An operation's sheet is the one exception** (#1917, the owner's « Icône au milieu », 2027-01-01): its category, day and account are rows in the card, under the amount, since they say what the operation is as much as they are chosen. Its figure is 50px at most, and ✕ stays still over the long page.
- **One key changes the figure**, a pale blue pill centred right under it (the owner, 2026-12-29, after « Tout ajouter », then three keys « −50 € », « −100 € », « Tout 900 € »: « juste un bouton, ça suffit. Faut juste qu’il soit bien positionné et qu’on comprenne bien ce qu’il fasse »). It says what it does and how much, never « Tout » alone (« c’est tout quoi ? »): « Prendre le maximum : 900 € » when money is taken somewhere, « Reprendre le mois dernier : 900 € » for each month's amount, « Comme d’habitude : 49 € » for a budget (the average of the last three full months, `usualOf`; an income without a plan, its known credits), « Prendre ce qui manque : 73,50 € » in « Réduire ». A touch puts the amount, the figure swells, the pill turns solid blue. No − and + around the figures of an envelope's money: the amount is typed.
- **Too much is said in the last line's place**, in red: « Au plus sur Livret A · 900 € » where « Après le retrait » was. The card keeps its height, no line is left empty, and the panel's key waits.
- **Every figure says what it is, beside the thing it counts** (the owner, 2026-12-29: « Tout · 6 913,63 € » and « Nouveau total » were not understood). What an account or an envelope holds is on its own field (« Compte courant », « 6 913,63 € disponibles » under it); the card says what is there now, then what will be, the second one bolder and bigger (« Déjà de côté · 1 080 € », « Après l’ajout · 1 180 € », « — » until an amount is typed).
- **Then the usual key**, and « Supprimer » or « Retirer » under it, a full red key with its icon in the three versions, « Archiver » in white beside it when there is one (the owner, 2026-12-29, on the app's pale red one: « il est pas lisible, il manque de contraste avec l’arrière », #1705). No title above the card; [‹ and ✕](#the-top-of-a-panel-1707) are above it, never in it.
- **An amount that is not there yet is not an error**: the key is pale until the panel can be saved. What is wrong (more than there is) is said at once, in place of the last line.
- **Several amounts, one after the other** (the owner's « Un par un », « Mes soldes »): the same card for each thing in turn, its badge in the middle, the others smaller and paler on each side, a ✓ on those typed, a tap goes straight to one. The key is « Suivant », even with nothing typed (that one is passed over), then « Enregistrer » on the last one, or as soon as all the others are typed. The cursor goes from one amount to the next, so a phone keeps its keyboard; the card keeps its height.
- **A balance may be below zero** (`SignSwitch` in both, 2026-12-29): one switch is the sign of the figure, against it, and no « + » or « − » is written beside it (the owner: « c’est directement le bouton qui gère ça »). The sign in effect is on a blue disc, level with the figure; the other waits behind it, small and grey, up and to the left. A tap and they trade places, half a turn around each other, so that one sees a second tap turns them back. On « − » the card says « À découvert » under the name. The same switch, smaller, is the sign of a new account's balance on its cheque (`cardInk`) and, in the app, of a statement's line typed by hand (`onPage`).
- **A value that moves by steps** (#1691): a solid blue disc against each side of the figure, always a real « − » and a real « + », whatever the step, like the sign of a new account's balance, grey when it can go no further (`StepDisc` in both; readers hear the step, « Moins 10 € », from `stepWords` of `@capi/shared/step-keys`). The owner refused, on 2026-12-29, the step written on the key (« −10 € », « +5 % », « −1 »: « toujours mettre plus et moins »), pale discs and discs at the card's edges. A budget, a planned income, a shared line, an estimate's line, the margin, a share of the key, what an envelope gives up (its last step is what is left) have them.
- **A bar says what the figure means** (#1691, the owner's « Une barre », 2026-12-29: « par mois », « sur 60 € », « Repris · encore 53 € à choisir » were tiresome and left the panels empty): last in the card, under the figure and its key (« le bouton doit vraiment être en dessous du gros chiffre, et la barre en dessous du bouton »), 52 px high, it moves with the figure. What is wrong with the amount takes its place, so the card keeps its height. A budget or a shared line: « 56 € payés », « reste 24 € », amber and « 50 € de trop » once over; an income: « reçus », « encore », « de plus »; an estimate's line the same from what is paid for it; « Réduire »: « 20 € trouvés », « encore 53,50 € »; the key: « 65 % répartis », « libre 35 % ». No bar when there is nothing to compare to: a new line, a plan that starts after the month shown, spending the month does not detail.
- **Two amounts that make a third stand side by side** (`SliceBar`): the margin, « 1 630 € prévus » in grey beside « 163 € de marge » in blue, then « Objectif · 1 793 € » (the owner did not understand « + 163 € de marge » nor the stripes at the bar's end: each part says what it is, in its own colour); a shared bill, a slice per person, mine first and in orange (« Toi » in the app, « Vous » on the web).
- **How many shared a bill is touched, not added** (the owner: « ça n’a aucun sens de faire plus ou moins une personne »): « On était combien ? », a card under « Ma part » with round numbers 2 to 6, « … » for up to 19 (`HowMany`). My part typed instead, none is chosen; a number touched shares equally again.
- **A note says it is one** (#1708, the owner: « il faut qu’on comprenne direct »): « Note » in small above its text, whole on as many lines as it takes (past eight on the web, it scrolls); empty, « Ajouter une note » (`NoteRow` in the app, `SettingNoteRow` on the web).
- **Everyday words**, no sentence: nobody should have to know what a linked transfer, a value's day or « libre » is. An account's money outside its envelopes is « disponibles ».

| Piece                     | Web                            | App                      |
| ------------------------- | ------------------------------ | ------------------------ |
| The card                  | `MoneyCard` (`sheets/`)        | `MoneyCard` (`amount/`)  |
| The figure                | `BigAmountField` (`amount/`)   | `MoneyFigure`            |
| A field to choose         | `ChoiceField` (`sheets/`)      | `ChoiceField`            |
| − and + beside a figure   | `StepAmount`, `StepDisc`       | `StepAmount`, `StepDisc` |
| The pill under it         | `WithShortcut` (`sheets/`)     | `WithShortcut`           |
| The bar, the slices       | `FigureBar`, `SliceBar`        | the same                 |
| − +, the pill and the bar | `PlannedAmount` (`sheets/`)    | `PlannedAmount`          |
| A row's amount as a page  | `CardPage` (`sheets/`)         | `MoneyPage`              |
| What the pill says        | `@capi/shared/amount-shortcut` | the same                 |
| One amount after another  | `walk` (`MoneyWalk`)           | `walk`                   |
| The whole panel           | `MoneySheet`                   | `MoneyForm`              |
| The figure's size, spaces | `@capi/shared/amounts`         | the same                 |
| What the card says        | `@capi/shared/panel-facts`     | the same                 |
| What the bar says         | `@capi/shared/figure-bar`      | the same                 |

On it since #1634: a value, a balance, a price, « Liquidités », a dividend, « Montant investi »; since #1632 and #1633: « Ajouter », « Retirer », « Déplacer », « Mettre de côté », « Chaque mois » and each reserve's part, whose rows are in the card since each opens its own amount. « Mes soldes » since #1635, one account at a time. A budget, a planned income, the margin, a share of the key, « Réduire » and « Ma part » since #1691; a line of an estimate keeps its name and icon above the white card of the amount. A savings account's rate since #2001: the figure in « % » (`amount.rate`) and a day that may be to come (`day.max`). The same bar at 36px (`size="row"`, `rowBar`) is a Budget row's since #1814, in the app and on the web.

## Toasts (#1628)

The owner's « Bulle en haut » (2026-12-29), the same in the three versions: a white bubble centred at the top of the screen, as wide as its words, one at a time. The web calls `toast.success` / `toast.error` of `#/lib/toast` (never Sonner itself, lint), the app `toast({ text })` / `toastFailed(text)` (`ui/Toast.tsx`). What it says:

- **One line, or two by design** (the owner, 2026-12-29), never a sentence that wraps: `toastLines` (`@capi/shared/toast-lines`) measures the words against the screen, the text size and « Annuler »; too long, it cuts the text at its « · », « : » or comma, what happened in bold, what to do or which one in grey under it. Each part holds 30 letters, 20 beside « Annuler » (lint for the written ones).
- **The event first, then the name**: « Catégorie archivée · Cadeaux », never the name first: a long name is cut at its end, the event never.
- **A few everyday words, one thought**: no explanation, no name in « », no full stop at the end (lint).
- **Done**: what is now true, « Budget enregistré », « Catégorie supprimée · Courses ». « Annuler » when it can be undone.
- **Not done**: what did not happen, then what to do, « Budget pas enregistré, réessayez ». Never « Une erreur est survenue », never a code.
- **The same event says the same words everywhere**: « Pas de connexion, réessayez », « Session expirée, reconnectez-vous », « Trop d’essais, réessayez dans un instant », « Ça n’a pas marché, réessayez » when nothing better is known. The web says « vous », the app « tu ».
- What needs a sentence to be understood is not a toast: it stays written in the panel or the page it is about.

## Questions before something goes (#1875)

The owner's « Au centre » (2026-12-31), the same in the three versions: a small window in the middle instead of alerts « impossible de tout lire ». The web draws it with `ConfirmDialog` (`@capi/ui`), the app with `ask({ question, run })` (`lib/ask.ts`, drawn by `ui/AskWindow.tsx`, never `Alert.alert`). The words are `QUESTIONS` (`@capi/shared/questions`), one place for both, checked by its spec:

- **The title is the question**: the verb and the thing, « Supprimer Cadeaux ? », « Ne plus relier Camille ? ».
- **At most one line under it** (55 letters, no full stop), and only what changes the decision: « Les mois passés le gardent ». Nothing when there is nothing to know; never « irréversible ».
- **The action's key is one short verb** (11 letters), the title's when it fits: « Supprimer », « Retirer », « Arrêter ». The other key is « Annuler », or « Garder » / « Continuer » when « Annuler » would be unclear.
- **A picture before words**: the thing's icon and colour (`look`), where its content goes (a category in use), the icons of what goes off with it (a module).
- **Kept as pages of their own**, with a name to type: deleting a bank account and the Capi account.

## Method

1. **The ticket** names the three versions in its Scope, each with what changes there or « nothing to change » and why (the `capi-ticket` skill).
2. **The mockups** show the three: the app or the web at 390px, and the web at 1280px. One decision card for all of them (the `capi-design` and `capi-appli` skills).
3. **The build** changes the three in the same pull request when it stays readable. Otherwise the other version gets its own issue, filed and linked before the first pull request merges, so nothing is left to memory. A rule both need is written once, in `@capi/shared` ([shared rules](../architecture/codebase.md#shared-rules-1329)).
4. **The check** looks at the three: the web at 320, 390 and 1280px (the `capi-verif` skill) and the app's screen (the `capi-appli` skill).
5. **The pull request** says in « How tested » what was looked at in each version, or which issue carries the one left for later. Its « À tester » steps cover each version it changes.
6. **The docs** of both sides are updated: the feature's file in `docs/domain/` and the screen's file in [`mobile/`](mobile-app.md).

A change with no screen (API, import, MCP, CI) has nothing to compare, but a new route or figure a screen will show still gets its three versions when the screen is built.
