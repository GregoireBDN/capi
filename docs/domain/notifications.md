# Notifications

Capi tells the user things on the phone (Web Push) and by email (#721, epic #727). The catalogue of 29 notifications, the settings and the defaults were chosen by the owner on 2026-12-04 (page « Notifications de Capi »). This file is the foundation; each notification's ticket (#723–#726) adds its kind, and Réglages › Notifications (#722) its screen.

## In short

- **Never an amount on a locked screen**: a notification's text never carries an amount, a balance, a bank label or an account number; only a short title, maybe one line, and the page to open. `notification-text.ts` checks it before queueing (a programming error throws) and the database checks it again on `notification_queue` (no `€`, no figure with cents, no run of five digits). The detail opens in Capi, after sign-in.
- **One way out**: every notification goes through `NotificationsService.notify(kind, message)`, as the current owner. It reads the user's choice for the kind (on or off, channel `push`, `email` or `both`; no row = the kind's defaults in `notification-kinds.ts`), their quiet hours and their daily digest, queues it in `notification_queue` and sends what is due.
- **Quiet hours** (default 22 h–8 h, Europe/Paris, on): what falls inside waits for the end. **Daily digest** (default off, 19 h): what is not `urgent` waits for the digest's time and goes as one notification per channel, « Résumé du jour » with the titles, when several are due. A queued row is deleted before it is sent: nothing goes twice, a failed send is not retried.
- **Reminders** (time and days, Europe/Paris): `NotificationsJob` runs every minute for each user in a transaction of their own (`asOwner`): it queues the reminders whose time has come today (once a day: `last_reminded_on`) and sends what is due. A reminder kind registers its message with `registerReminder(kind, fn)`; `fn` may answer null (nothing today). Started by `main.ts` only, never by specs or scripts.
- **Channels**: `webpush` (`WebPushService`, the `web-push` library, payload encrypted by it, TTL one day) and `email` (`EmailService.sendMail('notification', …)`, template `email/templates/notification.tsx`). A native app's channel (Capacitor, with the stores, #554) would be a third beside them.
- **What others ask** (#580): another user's request reaches the owner through a shared table, never by writing as them; `NotificationsJob` runs each `registerInbox` source as each user before the reminders (`repayment_requests` → `repayment_requested`).

## Between friends (#580)

- **What a linked friend did** is written by the database as the one who acted, in the shared table `friend_notices` (ids only, never a title or an amount): the triggers `contact_links_notify` (a link asked of someone who has an account; a link accepted), `shared_claims_notify` (an expense to share added, contested; a repayment the one who owes publishes) and `shared_budgets_notify` (a shared budget offered, joined, left), and the invitation's acceptance (`noticeInvitationAccepted`: whoever asked to link with that address learns they joined). A notice still waiting for the same thing is not written twice.
- `FriendNoticesService` (an inbox, like `repayment_requests`) reads the notices addressed to the owner in their own session, notifies and marks them told (`friend_notices_sides`: only the one told, once). Several notices of one kind about claims from one person go as one notification (« Alex a ajouté 2 dépenses à partager », the titles and days below, at most three lines and « et N autres »).
- Kinds: `link_requested` (asked, accepted), `invitation_accepted`, `shared_expense_added` (added, contested), `friend_repaid` (« Sam t’a remboursé », « … une partie »), `shared_budget_changed` (offered, joined, left; off by default). All live, by default on the phone **and** by email (a friend may not have Capi on their phone). The name shown is the recipient's own contact name for the other (their account name for a link not accepted yet); a name or a title that looks like an amount or a number is left out. **Never an amount.**
- **« Ne plus recevoir »** (#580): each notification email but security ones and the digest ends with a link to `/ne-plus-recevoir?u&k&t` (`unsubscribe.ts`: HMAC of user and kind, key derived from `JWT_SECRET`). The page asks for one tap (a mail scanner opening the link changes nothing), which calls the public `POST /api/notifications/unsubscribe` (throttled): that kind stops by email, and stays on the phone when it was on both. No `List-Unsubscribe` header (it needs a form-body parser the API does not have).

## Noter ma journée (#723)

- The first live reminder (`reminders/note-my-day.reminder.ts`): on by default, 21 h, every day; time and days in Réglages › Notifications. Title « Noter ma journée », text « Une dépense aujourd’hui ? Note-la en 10 s »; the tap opens `/dashboard?add=expense`, where the shell's `AddFromLink` opens « Ajouter une dépense » (the manual transaction sheet) and takes the parameter out of the address.
- « Seulement si je n’ai rien noté aujourd’hui » (on by default, `notification_settings.only_if_nothing_noted`, null = the default, the database refuses it on another kind): skipped on a day a transaction was added by hand (`manual`, `created_at` that day in Europe/Paris), a « Prévu » Capi made (#661) not counting.
- **A reminder goes at the time the user chose** (every reminder kind): it never waits for the daily digest, and when the quiet hours would push it to another day it is dropped, never sent the next morning (`notify(…, { reminderOn })` answers `late`).

## Reminders from « À faire » (#724)

`dashboard/todos/todo-reminders.ts`: six reminders that read the dashboard's « À faire » (`TodosService.list`, the same `buildTodos`), so the notification and the dashboard never disagree. **Each goes once per occurrence**: the writer answers `{ occurrence, message }`, and `runReminders` skips a message whose occurrence is `notification_settings.last_occurrence`, then stores it once queued or sent (not when the quiet hours dropped it: `late`).

| Kind                  | When (default)          | Goes when « À faire » lists          | Occurrence                        | Option                                                          | Tap                     |
| --------------------- | ----------------------- | ------------------------------------ | --------------------------------- | --------------------------------------------------------------- | ----------------------- |
| `statement_to_import` | Saturday 10 h, on       | an import, older than the delay      | the last bank day                 | delay 7 / 14 / 30 days (`stale_after_days`, ≥ 7 as « À faire ») | `/import`               |
| `close_month`         | from the 3rd, 10 h, on  | last month to close                  | the month                         | day of the month 1–28 (`remind_day_of_month`)                   | `/month-review?month=…` |
| `prepare_budget`      | 10 h every day, off     | the budget, after the close          | the month                         | time and days                                                   | `/budget`               |
| `to_review`           | the digest's time, off  | the review queue, from the threshold | the count, sent only when it grew | 1 / 10 (`min_count`)                                            | « À revoir »            |
| `investment_values`   | from the 1st, 10 h, off | a value out of date                  | the current month                 | day of the month                                                | `/accounts`             |
| `repayments_to_link`  | the digest's time, off  | repayments to link                   | the count, sent only when it grew | —                                                               | « À revoir »            |

- A **monthly** reminder (`reminder.defaultDayOfMonth`) goes from its day of the month on, at its time, so it catches up when « À faire » lists it later in the month. A **digest** one (`atDigest`) has no time: it is looked at once a day at the digest's time and waits for the digest like any other notification when it is on.
- Texts carry no amount and no contact's name: « Dernier relevé au 20 novembre », « Clôturer novembre », « 5 opérations à revoir », « 2 remboursements à lier »… Each option is refused on another kind, by the API (400) and by the database.

## Security (#726)

- The auth code tells `SecurityEvents` (`auth/security-events.ts`) what changed; `SecurityNotices` (`notifications/security-notices.service.ts`) listens, so auth needs nothing of the notifications. `emit` never waits nor fails: the notification goes in a transaction of its own as that user (`asOwner`), after the sign-in or the change, and a failure is logged by its class only.
- `security_new_sign_in`: a password or passkey sign-in from a device (`describeDevice`, « Chrome · macOS ») none of the user's sessions ever had; never the account's first sign-in, a sign-up or the previews' demo sign-in. `security_sign_in_changed`: a passkey added or removed, the password changed or reset. `security_token_created`: an access token created, a remote MCP connection approved. Text: what happened and « Pas toi ? Réglages › Sécurité » (or « › Accès »), the device's coarse name at most.
- Locked on, at once (urgent), by default on the phone and by email. An admin account (#704) holds no private row, so it gets none.

## Placements et crypto (#726)

`crypto/crypto-reminders.ts`, both off by default and checked with the digest (`atDigest`), once per episode (occurrence):

- `crypto_prices_stale`: the held assets' prices are refreshed when due (`CryptoPricesService.quotes`, `auto`), then one from the price API older than three days is late: « Dernière mise à jour lundi » (or « le 30 novembre »), tap `/crypto`. Occurrence: the day of the oldest late price. Manual prices are never late; nothing when the price API is off.
- `wallet_sync_failed`: wallet accounts whose last sync failed (`crypto_sync_failed_at`): « Un portefeuille n’a pas pu se mettre à jour » (tap: its page) or « 2 portefeuilles… » (tap `/crypto`), never a name or an address. Occurrence: a hash of the failing accounts' ids.

## Réglages › Notifications (#722)

- The screen (`/settings/notifications`, `components/notifications/`), the owner's « A · Liste + feuille » (2026-12-04): this device and « Envoyer un essai », the devices with « Retirer », « Ne pas déranger » and « Résumé du jour » (a switch each, a tap on the name opens its times), then the notifications by family, a switch each; a tap on the name opens its sheet: Téléphone / Email / Les deux, a reminder's time and days, and the preview laid out as iOS draws it (frosted card, icon, the notification's name in bold with « maintenant », its text below; no hour or date, the owner's ask on #723). A notification's title is its name, its body the text. Every change is saved at once.
- **The catalogue** is `notification-kinds.ts`: the 29 kinds of the owner's page, each with its family and defaults. A kind is `live: false` until its ticket (#723–#726) starts sending it; Réglages lists it with « bientôt », and the choice made meanwhile is kept. The web app names and draws each kind in `components/notifications/kinds.ts` (a spec checks both lists match).
- **Security is locked on**: a kind whose name starts with `security_` is always enabled and never push only (`isLockedKind`, 400 from the API, and the check `notification_settings_security_locked`).
- Per-kind options (threshold, categories, delay…) come with each kind's ticket.
- Routes (session only): `GET /api/notifications/settings` (every kind with the user's choice or its defaults, quiet hours, digest), `PUT /api/notifications/settings/kind`, `PUT /api/notifications/settings/preferences`, `DELETE /api/notifications/devices/:id` (« Retirer »; on this device the browser unsubscribes too).

## Devices

- `push_subscriptions`: one row per device and user, `(user_id, endpoint)` unique, a name from the user agent (« iPhone », « Android », « Mac »…), `last_used_at` on each accepted push. **Only a 404 or 410 from the push service deletes it** (the device unsubscribed), or an endpoint that is not a known push service (below); signing out never does. Turning the switch off unsubscribes in the browser only: the next push gets 410 and the row goes.
- **Known push services only** (#764): an endpoint must be https, port 443, without user or password, at a host of `PUSH_SERVICE_HOSTS` (`notifications/push-services.ts`: FCM `fcm.googleapis.com` for Chrome and Android, Apple `*.push.apple.com`, Mozilla `updates.push.services.mozilla.com`, Windows `*.notify.windows.com` for Edge), so the API never calls another address. Checked in the DTOs (400 on subscribe and on « Essai ») and again before every send, where a row that fails is deleted without being called (log `push <kind>: unknown push service, device removed`). No database check: the list is an outside fact that changes with the browsers, and the send-time check, which every push goes through, is the lock.
- The same browser signed in as two users is two rows, one per user: each user's pushes go to it.
- Routes (session only, `@TokenAccess('none')`): `GET /api/notifications/push-key` (the VAPID public key), `GET /api/notifications/devices`, `POST /api/notifications/devices` (subscribe, or renew the keys and name), `POST /api/notifications/test` (« Essai » to the calling device, by its endpoint, right away whatever the quiet hours; throttled).
- **VAPID keys**: `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (both or neither) when set; otherwise the API makes a pair once and keeps it in `web_push_keys` (global, one row), so previews, staging and production push with no setup. Changing the pair makes every device subscribe again (the web app does it when the switch is turned on). `VAPID_SUBJECT` defaults to `APP_URL` when it is https.

## The phone

- The service worker (`apps/web/src/sw/worker/service-worker.ts`, logic in `sw/push.ts`): `push` **always** calls `showNotification` (iOS revokes the subscription of a site that pushes silently), with a fallback title « Capi » for an empty or broken push; it sets the app badge (`setAppBadge`) to the count the server sent, the operations in « À revoir », and clears it on 0. `notificationclick` opens the page named in the payload (a path of the app only, else the dashboard), in the open app when there is one.
- iPhone and iPad: Web Push exists only in the installed app (iOS 16.4+, Capi on the home screen). In Safari, Réglages shows « Ajoutez Capi à l’écran d’accueil ». Android Chrome and computers: in the tab too.
- Réglages › Notifications › « Notifications sur cet appareil » (switch) and « Envoyer un essai » (`components/settings/PushSettings.tsx`, `lib/pwa/push.ts`): the permission is asked from that tap, as iOS requires. Hidden where Web Push does not exist (`pnpm dev`: the service worker is registered in production builds only).
- Security headers: nothing to add. The browser talks to the push service itself; `connect-src` and `worker-src` stay `'self'`.

## Logs

The kind and the HTTP status only (`push budget_over: 201`, `push test: 410, device removed`), never the text, the endpoint or the user. Emails log like every email (`emails.md`).

## Tests

`apps/api/src/notifications/notifications.service.spec.ts` (fake push service and mailer, synthetic data): a user never pushes to another's devices, 404 / 410 delete the device, an unknown push service is never called (`push-services.spec.ts`: the allow-list and the 400s), quiet hours delay, the digest groups, a kind turned off sends nothing, email and both, reminders once a day on their days, the payload snapshot without an amount, and a spec per database rule. « Noter ma journée »: `reminders/note-my-day.reminder.spec.ts` (time and days, skipped when something was noted, not for a « Prévu », the digest and quiet hours, never another user). « À faire » (#724): `dashboard/todos/todo-reminders.spec.ts` (each kind fires, never twice for the same occurrence, follows its setting, no amount in the text, the database checks). Security (#726): `security-notices.service.spec.ts` (a new device only, the passkey, password and token events, only to the user it is about, never an admin); crypto: `crypto/crypto-reminders.spec.ts`. Web: `sw/push.test.ts`, `lib/pwa/push.test.ts`, `components/settings/PushSettings.test.tsx`. The real thing: the owner's iPhone (installed app) and Android Chrome from the PR preview.
