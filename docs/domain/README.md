# Domain details

Each feature's details, moved out of [`CLAUDE.md`](../../CLAUDE.md) by #422 so that the file every agent session loads keeps only the product, the domain rules, the workflow, the commands and the architecture in short. Read the file of the feature you change, and keep it up to date in the same PR.

| File                                                 | What it holds                                                                                                          |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [`several-users.md`](several-users.md)               | Owner in place, request scope, the two locks, database specs, « Mes données », « Confidentialité » (#552)              |
| [`modules.md`](modules.md)                           | The core and the modules each user switches (ADR 0013): registry, switches, `@RequiresModule`, the web guard           |
| [`transactions.md`](transactions.md)                 | Kind follows category, transfer links, manual transactions, hand edits, splits, the transaction editor                 |
| [`money-owed.md`](money-owed.md)                     | Contacts, receivables, repayments, the counting rule, shared recurring items, « Remboursements »                       |
| [`usual-shares.md`](usual-shares.md)                 | « Partage habituel »: the categories always shared with someone, « Juste pour moi » (#1879)                            |
| [`recurring.md`](recurring.md)                       | Detection, prepaid subscriptions, cancellation                                                                         |
| [`months-and-dashboard.md`](months-and-dashboard.md) | Partial months, the month bar and navigator, Opérations filters, the end-of-month forecast, the dashboard              |
| [`todo.md`](todo.md)                                 | « À faire »: the list, its order, each task done on its card; phone and computer (#1868)                               |
| [`budgets.md`](budgets.md)                           | Planned income, tracked budget lines, shared expenses in budgets                                                       |
| [`envelopes.md`](envelopes.md)                       | Envelopes: allocations per account, « libre », split keys, offers, spending and the budget                             |
| [`salary.md`](salary.md)                             | Salary set by hand, payslips, the link to the salary bank row (#791)                                                   |
| [`month-close.md`](month-close.md)                   | « Bilan du mois », closing and reopening, frozen reports and their versions                                            |
| [`money-flow.md`](money-flow.md)                     | « Où va l'argent »: sources, blocks, how an expense finds its block (#998)                                             |
| [`accounts.md`](accounts.md)                         | Meal vouchers, archive or delete, a cash account's page, account lists                                                 |
| [`investments.md`](investments.md)                   | Value snapshots, a PEA's lines, one invested amount per account, the investment summary, Épargne                       |
| [`crypto.md`](crypto.md)                             | Index of the five crypto files below                                                                                   |
| [`crypto-holdings.md`](crypto-holdings.md)           | Holdings and prices, the cost basis                                                                                    |
| [`crypto-wallets.md`](crypto-wallets.md)             | Sources, wallet sync, the wallet page, observed movements and matching                                                 |
| [`crypto-add.md`](crypto-add.md)                     | « Ajouter des cryptos »: by platform or wallet, statement, address                                                     |
| [`crypto-imports.md`](crypto-imports.md)             | Exchange and Ledger Live imports                                                                                       |
| [`crypto-pages.md`](crypto-pages.md)                 | Stored first and live second, daily values, the Crypto page                                                            |
| [`imports.md`](imports.md)                           | Undoing an import, reconciliation, the spreadsheet history import                                                      |
| [`import-formats.md`](import-formats.md)             | The standard CSV formats (cash, investments), import profiles per source, unknown files                                |
| [`bank-connections.md`](bank-connections.md)         | Bank connections (ADR 0014): consents, which account a bank account feeds, changing provider, setup                    |
| [`phone-capture.md`](phone-capture.md)               | The « Capi » iPhone shortcut (#1018): Siri and Apple Pay text, cards and their account, signing                        |
| [`categorization.md`](categorization.md)             | Rule order, the review queue, categories and seed data                                                                 |
| [`data-key.md`](data-key.md)                         | Each user's data key (ADR 0011 B1, #745): wrappers, session cookie, recovery key, resets                               |
| [`documents.md`](documents.md)                       | The document vault (#789): encrypted files, the 5-minute lock, quota, export and deletion                              |
| [`privacy.md`](privacy.md)                           | No real data, what is never logged, no analytics, CSV exports; GDPR documents in [`../gdpr/`](../gdpr/README.md)       |
| [`usage.md`](usage.md)                               | The testers' counters (#1523): who is counted, what is kept and never kept, how the apps count, refusing               |
| [`admin-site.md`](admin-site.md)                     | The admin's own site (#1682): its address, its build, the testers' figures and how they are read, choosing the testers |
| [`feedback.md`](feedback.md)                         | What testers send (#1685): a picture of a page and a few words, encrypted, read and settled by the admin               |
| [`announcements.md`](announcements.md)               | Messages the admin shows some users at their next opening (#1850): to whom, when, for how long, the blue screen        |
| [`auth-and-sessions.md`](auth-and-sessions.md)       | Sessions and cookies, passkeys, personal access tokens, remote MCP OAuth, SSR session renewal                          |
| [`emails.md`](emails.md)                             | Sending emails: one path, plain text, inline logo, retries, health, the test email, privacy                            |
| [`notifications.md`](notifications.md)               | Web Push and email notifications: one way out, quiet hours, digest, reminders, devices                                 |
| [`guided-demo.md`](guided-demo.md)                   | The demo the welcome opens on: the seven gestures played by themselves, their script, the made-up assistant            |
| [`example.md`](example.md)                           | « Voir un exemple »: the example account apart, its pass, the blue frame                                               |
| [`invitations.md`](invitations.md)                   | Invitations from the admin, the `/inscription` sign-up page, the first-run screen                                      |
| [`web-conventions.md`](web-conventions.md)           | Index of the three web files below                                                                                     |
| [`web-shell.md`](web-shell.md)                       | The app shell, page headers and actions, settings pages                                                                |
| [`web-mobile-layout.md`](web-mobile-layout.md)       | Month pages, amounts, dates, pickers, sheets, mobile layout, the mobile audit                                          |
| [`web-surfaces.md`](web-surfaces.md)                 | The E look                                                                                                             |
| [`pwa.md`](pwa.md)                                   | Manifest, icons, service worker, HTTP cache policy, security headers                                                   |
| [`search.md`](search.md)                             | The search that finds anything: what it finds, the shared rule, where a result leads                                   |
| [`three-versions.md`](three-versions.md)             | Every change looked at in the Expo app, the web on a phone and the web on a computer: the rule and its method          |
| [`mobile-app.md`](mobile-app.md)                     | The Expo phone app: the index of `mobile/`, one file per screen, one for what they all follow                          |
| [`assistant.md`](assistant.md)                       | The assistant without a paid AI (#1667): requests, example phrases, reading amounts, days and names, the exam          |
| [`mcp.md`](mcp.md)                                   | The MCP tools, prompts, output, remote transport, tests                                                                |
| [`containerisation.md`](containerisation.md)         | Client IP and trusted proxies, the production stack, images                                                            |
