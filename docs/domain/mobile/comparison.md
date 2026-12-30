# Phone app: every page against the web's (#1505)

Part of the phone app's doc: [index](../mobile-app.md).

The epic's acceptance (#1325) says « same figures as the web app everywhere ». On 2026-12-27 every page of `lib/pages.ts` was opened in the app (its browser build) and on the web at 390 px, signed in as the demo account on the same database, and the two screens read side by side: each figure, each row, each action. The app was read again at 320 px.

## The table

« Same » means the same figures, rows and actions; words that only a screen reader hears, and the order of two blocks, are not differences.

| Page                              | Figures | What differs                                                                                                                                        | Issue        | Look (#1532)                            |
| --------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | --------------------------------------- |
| Tableau de bord `/`               | Same    | Same                                                                                                                                                |              | #1541, #1557                            |
| À faire `/todo`                   | Same    | Same                                                                                                                                                |              | #1557                                   |
| À confirmer `/to-confirm`         | Same    | The app also says where a payment comes from (« Apple Pay », « Dictée »)                                                                            | Kept         | #1555                                   |
| Budget `/budget`                  | Same    | No « ⋮ »: « Proposer les objectifs » and « Proposer les revenus » are keys under the page                                                           | Kept         | Same; #1542, #1541                      |
| Budget à deux `/shared-budgets/…` | Same    | Same                                                                                                                                                |              | Same                                    |
| Opérations `/transactions`        | Same    | An operation's panel had a stale « Autres réglages sur le web »: removed, it has every setting. No « Tout sélectionner », sum or delete for several | #1510's list | #1542                                   |
| Abonnements `/subscriptions`      | Same    | A row's second line (« +1,50 € depuis septembre », « Partagé avec … ») is in its panel, the row keeps an icon                                       | Kept         | #1546, #1541                            |
| L'année qui vient                 | Same    | Same                                                                                                                                                |              | Same (#1553)                            |
| Bilan du mois `/month-review`     | Same    | No CSV file of the report                                                                                                                           | Kept (#1344) | Same (#1550); #1542                     |
| Bilan de l'année `/year-review`   | Same    | Same                                                                                                                                                |              | Same (#1550)                            |
| Prévision `/forecast`             | Same    | Same                                                                                                                                                | Fixed        | Same                                    |
| Répartition `/money-flow`         | Same    | The flow is drawn by the app, no PNG to share                                                                                                       | Kept (#1344) | #1552                                   |
| Patrimoine `/accounts`            | Same    | A new « Solde seul » account could not start below zero: fixed (« + / − » key)                                                                      | Fixed        | Same (#1546); #1541                     |
| An account's page                 | Same    | The envelopes' warning is one line on both (#1531, « Plus tard » gone). No history of values pasted (dropped on the web too, #1278)                 | Fixed        | A placement: same (#1548); #1547, #1541 |
| Patrimoine net `/net-worth`       | Same    | Same                                                                                                                                                |              | #1542                                   |
| Crypto `/crypto`                  | Same    | A key could not be copied: fixed (« Copier la clé », the share sheet). An exchange's export and Ledger Live's history are imported on the web       | Fixed, kept  | #1557                                   |
| Réserves `/reserves`              | Same    | In « Ranger » an amount could not be typed to the cent: fixed                                                                                       | Fixed        | Same (#1553)                            |
| Enveloppe `/envelopes/…`          | Same    | A colour outside the ten swatches cannot be chosen (one set on the web is kept)                                                                     | #1519        | Same                                    |
| Salaire `/salary`                 | Same    | « Novembre · le 27 nov. » said the month twice: now « le 27 », as on the web                                                                        | Fixed        | #1557, #1542                            |
| Dépenses partagées `/owed`        | Same    | Same                                                                                                                                                |              | #1541, #1557                            |
| Relevés `/import`                 | Same    | No file from Google Drive (the iPhone's file picker reaches it)                                                                                     | Kept         | Same                                    |
| Documents `/documents`            | Same    | « Sans mot de passe la prochaine fois » waits for passkeys                                                                                          | #1351        | Same                                    |
| Assistants `/assistants`          | Same    | No « Bientôt » row (Mistral, Grok, DeepSeek); connecting on a computer and the Skill's download stay on the web                                     | Kept         | #1545                                   |
| Réglages `/settings`              | Same    | Passkeys; notifications on this phone                                                                                                               | #1351, #1352 | Same                                    |
| Catégories `/categories`          | Same    | A colour outside the ten swatches                                                                                                                   | #1519        | #1541                                   |
| Règles `/rules`                   | Same    | A rule is opened from its category, not from the order list                                                                                         | Kept         | #1541                                   |
| Menu `/menu`                      | Same    | The account's disc had one letter (« C »): now the web's two initials (« CD », `@capi/shared/initials`)                                             | Fixed        | #1557                                   |

« Kept » is a choice written in the screen's own file; an issue is a screen or a control of its own, and blocks #1355.

## The look (#1532)

On 2026-12-27 the same pages were put side by side again, the web at 390 px beside the app's browser build, for how each block is drawn: its shape, order, size and words. The figures being the same, the « Look » column of the table names the issue that realigns a page, or « Same ». Each issue changes the three versions (the app, the web on a phone, the web on a computer) and blocks #1355. The pairs: the project's page « App et site côte à côte », and `issue-1532/` in the project files.

Two differences come back on most pages and have their own issue: where a page's actions are (the web's « ⋮ » menu, the app's keys under the page, #1541) and where the month's keys are (#1542). The settings pages are drawn the same since #1543: the web took the app's bold section titles, discs, colours, words on the right in Sécurité, chevron in Notifications and red « Se déconnecter »; the app took the web's check under a theme and shows how many script accesses there are. The panels that move money are the « Same » since #1556: « Ajouter », « Mettre de côté », « Chaque mois », « Montant investi », « Hors budget » and « Mes soldes » open on the big figure with their key across the bottom, on the web as in the app; so do a value, a price, « Liquidités » and a dividend, on [one model](../three-versions.md#money-panels-1631) since #1631. Réserves and « L'année qui vient » are the same since #1553: the web took the app's « À ranger » on top with its blue count, its grey key « Nouvelle réserve », its cushion row, the words above the year's figure and the one « Mettre de côté » card under the months, its key across it; the app took the web's line that opens the year's envelope. Sixteen panels were opened on both sides; the others are still to compare, as are the app on a real iPhone and the dark theme.

## What the app does that the web's phone pages do not

For the owner to decide, since the three (app, web on a phone, web on a computer) move together: where a payment noted on the phone comes from, on « À confirmer ». Nothing was changed on the web here. Prévision's Menu row is on the web too since #1551. « À ranger » at the top of Réserves was decided with #1553: the web follows the app.

## Small screens

At 320 px every page fits its width without a sideways scroll. A long title is cut in the header (« Dépenses parta… », « Tableau d… »): the header is being redone with the way back (the owner's ask of 2026-12-27), so it is left to that change. A big figure too wide for its place (« 61 156 € » beside its change) shrinks on an iPhone (`adjustsFontSizeToFit`); the browser build cuts it instead, which is not what the phone shows.

## Not checked

A slow network and an account with a single month of data were not played here: the demo data always has fourteen months. The panels were read from their screens' files and the pages that open them; sixteen were then opened on both sides for [the look](#the-look-1532).

A placement's page (PEA, compte-titres, life insurance, employee savings) is drawn the same since #1548; what it shares with a bank account's page is still to align there: the header's icon and « Plus d’informations » (#1547), where the actions are (#1541).

## The check

`apps/web/e2e/app-figures.spec.ts` reads the amounts in euros off the screen of the web page and of the app's page, on the dashboard, Budget, Patrimoine and Dépenses partagées, and fails when the two lists differ. How to run it: [Tests](tests.md#the-apps-figures-against-the-webs).
