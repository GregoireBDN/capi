# Phone app (`apps/mobile`)

The Expo app that will replace the web app on the phone (epic #1325, decision in [ADR 0015](../adr/0015-expo-app.md)). Today every page of the web app has its screen ([page by page](mobile/comparison.md), #1505); what is left is the installed app (#1349–#1355). The web app stays in service, on the phone too: every change is looked at in the app, the web on a phone and the web on a computer, kept aligned ([`three-versions.md`](three-versions.md)).

This page is the index (#1498): each part has its file in [`mobile/`](mobile/conventions.md). Read `conventions.md` and the file of the screen being changed, and update that file when the screen changes; a new screen gets a file of its own and its line here. The method is the `capi-appli` skill.

| File                                              | What it holds                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [`conventions.md`](mobile/conventions.md)         | What every screen follows: running it, folders, navigation, conventions, components, the gallery, versions |
| [`session.md`](mobile/session.md)                 | The session and its cookies, signing in, Face ID, what a lost phone exposes                                |
| [`opening.md`](mobile/opening.md)                 | The opening: the cover, its loader, the way to the first page or to an error (#1529)                       |
| [`tests.md`](mobile/tests.md)                     | Tests, the iPhone screenshots, adding a screen to them                                                     |
| [`adding.md`](mobile/adding.md)                   | Adding by hand, « À confirmer »                                                                            |
| [`dashboard.md`](mobile/dashboard.md)             | Dashboard, « À faire »                                                                                     |
| [`operations.md`](mobile/operations.md)           | Opérations                                                                                                 |
| [`subscriptions.md`](mobile/subscriptions.md)     | Abonnements                                                                                                |
| [`shared-expenses.md`](mobile/shared-expenses.md) | Remboursements, the contacts                                                                               |
| [`budget.md`](mobile/budget.md)                   | Budget                                                                                                     |
| [`crypto.md`](mobile/crypto.md)                   | Crypto                                                                                                     |
| [`accounts.md`](mobile/accounts.md)               | Patrimoine, Placements                                                                                     |
| [`reserves.md`](mobile/reserves.md)               | Réserves                                                                                                   |
| [`filing.md`](mobile/filing.md)                   | Documents importés (shared from another app), Ranger                                                       |
| [`statements.md`](mobile/statements.md)           | Relevés, Documents                                                                                         |
| [`reviews.md`](mobile/reviews.md)                 | Bilans, Où va l’argent                                                                                     |
| [`categories.md`](mobile/categories.md)           | Catégories, Règles                                                                                         |
| [`cars-salary.md`](mobile/cars-salary.md)         | Voitures, Salaire                                                                                          |
| [`settings.md`](mobile/settings.md)               | Réglages, Assistants                                                                                       |
| [`../search.md`](search.md)                       | The search that finds anything (`/rechercher`), the web's own                                              |
| [`../announcements.md`](announcements.md)         | The admin's message over the tabs (`/message`), the web's own                                              |
| [`comparison.md`](mobile/comparison.md)           | Every page against the web's: same, or the difference and its issue (#1505)                                |
| [`builds.md`](mobile/builds.md)                   | The installed app: identity, builds, staying compatible with the API (#1500)                               |
