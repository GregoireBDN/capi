# Phone app: every page against the web's (#1505)

Part of the phone app's doc: [index](../mobile-app.md).

The epic's acceptance (#1325) says « same figures as the web app everywhere ». On 2026-12-27 every page of `lib/pages.ts` was opened in the app (its browser build) and on the web at 390 px, signed in as the demo account on the same database, and the two screens read side by side: each figure, each row, each action. The app was read again at 320 px.

## The table

« Same » means the same figures, rows and actions; words that only a screen reader hears, and the order of two blocks, are not differences.

| Page                              | Figures | What differs                                                                                                                                                                  | Issue               |
| --------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Tableau de bord `/`               | Same    | Same                                                                                                                                                                          |                     |
| À faire `/todo`                   | Same    | Same                                                                                                                                                                          |                     |
| À confirmer `/to-confirm`         | Same    | The app also says where a payment comes from (« Apple Pay », « Dictée »)                                                                                                      | Kept                |
| Budget `/budget`                  | Same    | No « ⋮ »: « Proposer les objectifs » and « Proposer les revenus » are keys under the page                                                                                     | Kept                |
| Budget à deux `/shared-budgets/…` | Same    | Same                                                                                                                                                                          |                     |
| Opérations `/transactions`        | Same    | An operation's panel had a stale « Autres réglages sur le web »: removed, it has every setting. No « Tout sélectionner », sum or delete for several                           | #1510's list        |
| Abonnements `/subscriptions`      | Same    | A row's second line (« +1,50 € depuis septembre », « Partagé avec … ») is in its panel, the row keeps an icon                                                                 | Kept                |
| L'année qui vient                 | Same    | Same                                                                                                                                                                          |                     |
| Bilan du mois `/month-review`     | Same    | No CSV file of the report                                                                                                                                                     | Kept (#1344)        |
| Bilan de l'année `/year-review`   | Same    | Same                                                                                                                                                                          |                     |
| Prévision `/forecast`             | Same    | A Menu tile leads to it (the web's dashboard card is gone); the dates are not under the title                                                                                 | Kept                |
| Répartition `/money-flow`         | Same    | The flow is drawn by the app, no PNG to share                                                                                                                                 | Kept (#1344)        |
| Patrimoine `/accounts`            | Same    | A new « Solde seul » account could not start below zero: fixed (« + / − » key)                                                                                                | Fixed               |
| An account's page                 | Same    | The warning under the envelopes is one line on both since #1531 (« Il manque », « Réduire »; « Plus tard » gone). No history of values pasted (dropped on the web too, #1278) | Fixed               |
| Patrimoine net `/net-worth`       | Same    | Same                                                                                                                                                                          |                     |
| Crypto `/crypto`                  | Same    | A key could not be copied: fixed (« Copier la clé », the share sheet). An exchange's export and Ledger Live's history are imported on the web                                 | Fixed, kept         |
| Réserves `/reserves`              | Same    | « À ranger » is above the reserves (under them on the web). In « Ranger » an amount could not be typed to the cent: fixed                                                     | Fixed               |
| Enveloppe `/envelopes/…`          | Same    | A colour outside the ten swatches cannot be chosen (one set on the web is kept)                                                                                               | #1519               |
| Salaire `/salary`                 | Same    | « Novembre · le 27 nov. » said the month twice: now « le 27 », as on the web                                                                                                  | Fixed               |
| Dépenses partagées `/owed`        | Same    | Same                                                                                                                                                                          |                     |
| Relevés `/import`                 | Same    | No file from Google Drive (the iPhone's file picker reaches it); « Ajouter un relevé » for the web's « Ajouter un fichier »                                                   | Kept                |
| Documents `/documents`            | Same    | « Face ID la prochaine fois » waits for passkeys                                                                                                                              | #1351               |
| Assistants `/assistants`          | Same    | No « Bientôt » row (Mistral, Grok, DeepSeek); connecting on a computer and the Skill's download stay on the web                                                               | Kept                |
| Réglages `/settings`              | Same    | No « Installer l’app » (it is the app). Linking Google; passkeys; notifications on this phone                                                                                 | #1520, #1351, #1352 |
| Catégories `/categories`          | Same    | A colour outside the ten swatches                                                                                                                                             | #1519               |
| Règles `/rules`                   | Same    | A rule is opened from its category, not from the order list                                                                                                                   | Kept                |
| Menu `/menu`                      | Same    | The account's disc had one letter (« C »): now the web's two initials (« CD », `@capi/shared/initials`)                                                                       | Fixed               |

« Kept » is a choice written in the screen's own file; an issue is a screen or a control of its own, and blocks #1355.

## What the app does that the web's phone pages do not

For the owner to decide, since the three (app, web on a phone, web on a computer) move together: where a payment noted on the phone comes from, on « À confirmer »; « À ranger » at the top of Réserves; a Menu tile for Prévision. Nothing was changed on the web here.

## Small screens

At 320 px every page fits its width without a sideways scroll. A long title is cut in the header (« Dépenses parta… », « Tableau d… »): the header is being redone with the way back (the owner's ask of 2026-12-27), so it is left to that change. A big figure too wide for its place (« 61 156 € » beside its change) shrinks on an iPhone (`adjustsFontSizeToFit`); the browser build cuts it instead, which is not what the phone shows.

## Not checked

A slow network and an account with a single month of data were not played here: the browser build has no offline store ([offline](offline.md)), and the demo data always has fourteen months. The panels were read from their screens' files and the pages that open them, not each opened on both sides.

## The check

`apps/web/e2e/app-figures.spec.ts` reads the amounts in euros off the screen of the web page and of the app's page, on the dashboard, Budget, Patrimoine and Dépenses partagées, and fails when the two lists differ. How to run it: [Tests](tests.md#the-apps-figures-against-the-webs).
