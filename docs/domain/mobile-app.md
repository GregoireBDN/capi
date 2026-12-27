# Phone app (`apps/mobile`)

The Expo app that will replace the web app on the phone (epic #1325, decision in [ADR 0015](../adr/0015-expo-app.md)). Today: the navigation, the whole dashboard and « À faire » (#1333), « Opérations », « Dépenses partagées » and the contacts (#1338), Budget (#1336), Abonnements and « L'année qui vient » (#1337), Patrimoine and « Patrimoine net » (#1339), an investment account's page (#1340), Réserves (#1342), the Crypto page (#1341), the month's and the year's review, the forecast and « Répartition » (#1344), Salaire and Voitures (#1345), Catégories and Règles (#1346), Réglages with the account, the modules, the security, the data and the notifications, and Assistants (#1347), « Saisie automatique » (#1503), adding an expense, the theme, the ways in and the Face ID lock; the other pages say « Bientôt dans l’app » and open the web app's. The web app stays in service, on the phone too: every change is looked at in the app, the web on a phone and the web on a computer, kept aligned ([`three-versions.md`](three-versions.md)).

This page is the index (#1498): each part has its file in [`mobile/`](mobile/conventions.md). Read `conventions.md` and the file of the screen being changed, and update that file when the screen changes; a new screen gets a file of its own and its line here. The method is the `capi-appli` skill.

| File                                              | What it holds                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [`conventions.md`](mobile/conventions.md)         | What every screen follows: running it, folders, navigation, conventions, components, the gallery, versions |
| [`session.md`](mobile/session.md)                 | The session and its cookies, signing in, Face ID, what a lost phone exposes                                |
| [`opening.md`](mobile/opening.md)                 | The opening: the cover, its loader, the way to the first page or to an error (#1529)                       |
| [`tests.md`](mobile/tests.md)                     | Tests, the iPhone screenshots, adding a screen to them                                                     |
| [`offline.md`](mobile/offline.md)                 | Without a network                                                                                          |
| [`adding.md`](mobile/adding.md)                   | Adding by hand, « À confirmer »                                                                            |
| [`dashboard.md`](mobile/dashboard.md)             | Dashboard, « À faire »                                                                                     |
| [`operations.md`](mobile/operations.md)           | Opérations                                                                                                 |
| [`subscriptions.md`](mobile/subscriptions.md)     | Abonnements                                                                                                |
| [`shared-expenses.md`](mobile/shared-expenses.md) | Dépenses partagées, the contacts                                                                           |
| [`budget.md`](mobile/budget.md)                   | Budget                                                                                                     |
| [`crypto.md`](mobile/crypto.md)                   | Crypto                                                                                                     |
| [`accounts.md`](mobile/accounts.md)               | Patrimoine, Placements                                                                                     |
| [`reserves.md`](mobile/reserves.md)               | Réserves                                                                                                   |
| [`statements.md`](mobile/statements.md)           | Relevés, Documents                                                                                         |
| [`reviews.md`](mobile/reviews.md)                 | Bilans, Prévision, Répartition                                                                             |
| [`categories.md`](mobile/categories.md)           | Catégories, Règles                                                                                         |
| [`cars-salary.md`](mobile/cars-salary.md)         | Voitures, Salaire                                                                                          |
| [`settings.md`](mobile/settings.md)               | Réglages, Assistants                                                                                       |
| [`builds.md`](mobile/builds.md)                   | The installed app: identity, builds, staying compatible with the API (#1500)                               |
