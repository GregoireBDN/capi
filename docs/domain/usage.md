# The testers' counters (#1523)

Who tests Capi, for how long and what stops them, counted by Capi itself for the admin (epic #1680). The owner's choices (2026-12-29): a tester by their **first name, step, days, time and blockages**; the pages and gestures **without a name**; never money, operations, accounts, files, typed text or a bank. He picks who is a tester.

## In short

- **Only a tester is counted** (`users.tester_since`, set by the admin: `POST` / `DELETE /api/admin/users/:id/tester`, or the invitation, on by default), and only while they have not refused (`users.usage_refused_at`, `PUT /api/usage/refusal`, the switch « Aider à améliorer Capi » in Réglages › Confidentialité). For anyone else the apps send nothing, the API writes nothing (same 204) and the database refuses the row.
- **Refusing, or no longer being a tester, deletes** the rows with their name, in the database (`users_usage_forgotten`). The weekly counts stay: they say nothing of anyone.
- **Closed lists only** (`@capi/shared/usage`): pages, gestures, blockages and their causes. The DTO and a check constraint refuse any other text. **A name added to a list needs a migration** of the checks (`usage.constraints.spec.ts` fails otherwise).
- **No service, no script, nothing sent out of the server.**

## What is kept

| Table          | Holds                                                         | Name of the tester | Kept      |
| -------------- | ------------------------------------------------------------- | ------------------ | --------- |
| `usage_days`   | day (Paris), platform, seconds in front of Capi               | Yes                | 3 months  |
| `usage_blocks` | day, blockage, page, cause, how many times                    | Yes                | 3 months  |
| `usage_counts` | week (its Monday), page or gesture, platform, how many people | Never              | 13 months |

- None has `created_at` or `updated_at`: a day or a week, nothing finer. `usage_counts` has no user, not even a hash.
- `UsageRetentionJob` deletes the older rows every night.
- Outside row-level security, like the identity tables: written while someone signs in, read by the admin. A tester's rows with their name are in « Télécharger mes données » (`compte/temps-dans-capi.csv`, `compte/blocages.csv`).
- The step is not stored: the figures (#1683) read it from the account's state.

## How it counts

The web and the phone app tell one `UsageRecorder` (`@capi/shared/usage-recorder`) what happens; it holds what to send, once a minute and when Capi goes behind.

- **Time**: Capi in front, up to two minutes after the last touch, key or scroll: a tab left open counts nothing.
- **A page or a gesture** counts once a week: the device keeps the week's names (`capi:usage:<user id>` in the browser, `capi.usage` in the phone's Keychain, emptied at sign-out) and the API adds one. Someone on two devices counts on each platform: a reader takes the highest platform, never the sum.
- **A gesture** is a write that worked, a blockage « Pas enregistré » one that failed, both read from the API's answer in the generated client's interceptor (`usageOf`): no component has to know. Expected refusals (401, 403, 404, 409, 423, 426) are not blockages.
- **« Page en erreur »** is the error screen being shown (`ErrorScreen`), not each try behind it.
- **« Relevé refusé »**: the cause is read from the API's own message on the device; the message is never sent.
- **« Début abandonné »**: the welcome left on one of its screens, by « Passer » or by Capi going behind. Going to one's bank for the statement looks the same: a reader ignores it for someone who has gone further since.
- **« Connexion ratée »** is counted by the server (`SecurityEvents.signInFailed`), for a known tester, never awaited: the answer and its timing stay those of any wrong password.

A send that gets no answer goes with the next one; a refused one is let go.

## Three versions

The same `UsageRecorder`, words and switch in the three; only what tells it differs:

| What happens    | Web, phone and computer (`apps/web/src/lib/usage.ts`) | Expo app (`apps/mobile/src/lib/usage.ts`, #1681)                      |
| --------------- | ----------------------------------------------------- | --------------------------------------------------------------------- |
| In front        | `visibilitychange`                                    | `AppState`; `inactive` pauses, `background` sends                     |
| Someone's there | a touch, a key, a scroll                              | a touch anywhere (`GestureHandlerRootView`), a page or a panel opened |
| A page          | the address                                           | the address, the web's own; a panel keeps the page under it           |
| An answer       | the client's interceptors                             | the same; a call iOS cut while Capi was behind is not a failure       |

The privacy manifest of the app declares it ([builds](mobile/builds.md)). The admin reads the figures on [their own site](admin-site.md), never in the app.
