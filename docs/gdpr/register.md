# Register of processing activities (Art. 30)

Controller: the owner, as a private person (identity and contact: `apps/web/src/components/legal/controller.ts`). No joint controller, no representative, no DPO. Last reviewed: 2026-12-10 (#571, vault #789, Google sign-in #896, Google Drive #898); entry 7 on 2026-12-29 (#1523); entry 3 (#1844), entry 9 (#1850) and entry 2 (#1879) on 2026-12-31.

People concerned in every entry: **users** (invited adults with an account). Entry 2 also holds data about **third parties** named by a user (contacts in « Remboursements », counterparties in bank labels). Entry 5 concerns **invitees** who have no account yet.

## 1. Account and sign-in

- **Purpose**: create and secure the user's account, sign in, keep sessions, recover access.
- **Legal basis**: contract (Art. 6(1)(b), the terms of use).
- **Data**: display name, email, a photo if the user adds one (#1580: a small square JPEG cut on the device, metadata stripped, encrypted under the user's key; it may be their Google account's picture, fetched only when they tap « Photo Google »), which version of the terms they accepted and when (#761), password hash (bcrypt), passkeys (public key, device name), sessions (refresh token hash, device label, last use), email verification and password reset codes (hashes), the second step after the password (#566: an authenticator app's secret, encrypted; recovery codes and emailed sign-in codes as hashes; the count of wrong codes), personal access tokens and assistant connector grants (Claude, ChatGPT, Gemini: hashes, scope, last use, the version of the Capi Skill the assistant reported, #1057), a linked Google account (#896: a keyed hash of its id, linked and last used dates; never its email or a token).
- **Recipients**: none; emails go through the email processor ([`processors.md`](processors.md)).
- **Retention**: while the account exists; sessions 30 days without use; email codes 24 h, reset codes 1 h. Deleted with the account (cascade, #547), then present in backups up to `BACKUP_RETENTION_MONTHS` (12).

## 2. Personal finance tracking (the service)

- **Purpose**: import statements, categorize, show balances, budgets, envelopes, forecasts, investments, money owed, monthly reviews.
- **Legal basis**: contract (Art. 6(1)(b)).
- **Data**: accounts (name, type; no IBAN or account number is asked, only a keyed hash of the number printed on an imported statement PDF, never the number, #793), which ways of noting a payment from the phone were used (#1781), transactions (date, amount, bank label, category, notes; a payment captured on the phone also keeps how it was captured, the card or pass name, encrypted, the sender's key and a foreign amount as typed, #1017; each card name the iPhone shortcut sent, encrypted, with the account it pays from, #1018), imports (file name, counts; a file may come from the user's Google Drive, picked by them, #898; the file itself is not kept unless the user files it in the vault), bank connections (#1312, only for the controller's own account for now: provider, bank, state and end of the consent, the provider's references of the consent and of its accounts, encrypted, their kind and currency, the account each one feeds and the last day read; never a bank credential or an account number), the document vault (#789: PDFs the user files, such as statements and payslips, and receipts attached to an operation, a PDF or a photo, #889, each encrypted by its own key wrapped by the user's data key, so neither the operator nor a backup can read them; kind, account, period and size in clear, title encrypted), budgets, envelopes, the salary and payslips (employer, gross, net, tax withheld, net taxable; employer encrypted; the PDF is not kept unless filed in the vault, #791), rules, recurring items, investment values and lines, the rates of savings accounts (#2001: a percentage and its day), crypto holdings (wallet public key, under the user's own key, with a copy under the server's key only when they turn on « Synchro hors connexion », #749; quantities, hashed transaction ids), contacts (a name chosen by the user, and a photo if the user adds one, #1227: a 256 px square JPEG cut on the phone, its metadata such as place and device dropped by the API, under the user's key) and what they owe, shared fuel (#963: car names, encrypted, who usually drives each, a cost per km, and the km of a trip in the other’s car; #964: habitual trips, their name encrypted, who makes them, km and times a month, and the months one of the two had no car; #1125: a toll per trip and a wear per km per car, typed; the two addresses used to compute a trip's km are sent to IGN and never stored; #965: the odometer typed at a fill, if the user types it), month reviews and notes, the modules the user switched on or off (#980, a preference: ids and on/off only), the assistants' journal (#1058, `assistant_actions`: which token or connected app, the kind of rows, how many and their ids, when; never a label, an amount or a note), the words the user explained to the built-in assistant (#1712, `assistant_words`: the word and the shop it names, encrypted under the user's key, or the category, account, contact or envelope; only what they say themselves, never a question they ask).
- **Sensitive data**: none is asked for. A bank label can reveal health, religion, union membership or political opinion (a pharmacy, a donation, a union fee); Capi does not look for, infer or use it. Covered by the security measures of the DPIA ([`dpia.md`](dpia.md)).
- **Third parties' data**: a contact's chosen name, their photo if the user adds one (#1227), their part of the categories shared with them (#1879), and the amounts the user says they owe; labels naming a payee. Minimal, kept by the user, never contacted by Capi unless the contact is a Capi user the user links to (#561).
- **Recipients**: the users the user chooses to share with (linked contacts: only the shared rows, #561). Enable Banking (Finland), for a connected bank account only (#1312, [`processors.md`](processors.md)). IGN's Géoplateforme (French public body, EU) receives, from the server, the address text the user types in a trip sheet and the two points picked, to suggest addresses and give a road distance (#1125); no user id, cookie or other data goes with them, and Capi keeps neither the text nor the points ([`processors.md`](processors.md)). The operator can technically read the database (ADR 0011 option A: every direct access is logged and shown, #743; option B, encrypted free text, before go-live, #744; its per-user keys exist since #745, only wrapped, and each shared object has its own key sealed to its members, #750: [data key](../domain/data-key.md)).
- **On the user's device**: nothing to work without a network (#1624). What an older version kept there, encrypted, is erased at its first opening after the update, once the entries still waiting are sent.
- **Retention**: while the account exists; deleted with it, then backups up to 12 months. A bank connection's references: until the user ends it. The assistants' journal: 12 months, pruned as each entry is written (#1058). A word explained to the assistant: until the user forgets it (Réglages › Mes mots), or deletes what it names. A user can delete an import, an account, a transaction or a vault document at any time; the vault's files are removed with the account (#789).

## 3. Service emails and notifications

- **Purpose**: invitations, welcome, address verification, password reset, account locked after too many wrong passwords (#565), reminders the user switched on (#721–#724).
- **Legal basis**: contract for service emails; **consent** for push notifications (the browser's or the installed app's permission plus the user's switch in Réglages › Notifications), withdrawn at any time there, in the browser or in the phone's settings.
- **Data**: email address, display name; push subscription endpoint and keys per device; the installed app's device token, model and name per phone (#1501); notification preferences and options (thresholds, delays, the categories or accounts a notice watches, #725), quiet hours, what an alert already told (ids and dates only, #725), queued notifications (title and page only, never an amount or a label, checked by the database; the ids of the shared expenses they are about). The email about a shared expense also carries its title, day and amount, and the word of who contests it (2026-12-31).
- **Recipients**: email processor; the device's Web Push service (Apple, Google, Mozilla), which receives an encrypted payload it cannot read; Apple for the installed app (#1501), which can read the notification's title and line (never an amount or a label).
- **Retention**: preferences while the account exists; an alert's record while its condition holds (#725); a device until it is removed or the push service answers 404/410 (410 from Apple for the installed app); queued notifications until sent.

## 4. Security and abuse prevention

- **Purpose**: keep accounts and data safe, detect attacks, investigate incidents.
- **Legal basis**: legitimate interest (Art. 6(1)(f): protecting users' financial data), and the security obligation of Art. 32.
- **Data**: request logs (client IP, method, path without query, status, time; never a label, an amount or a query string, #181), rate-limit counters (in memory), password sign-in attempts per address (`password_sign_in_attempts`, #565: a keyed hash of the address typed, a count and two times; never the address, the IP or the password), the anti-bot proof of work (#567: spent challenges, and a keyed hash of the email and the IP for 15 minutes after a failed sign-in, in memory only, nothing sent to a third party), token and connector audit (`access_token_audit`, `oauth_audit`: method, route pattern, status), admin journal (`admin_audit`: ids and action only), database access log (`database_accesses`, #743: when, role, kind), the database server's log (sign-ins, and for a session other than the API's the class, command and table of each statement, pgaudit #754; never a statement or a value).
- **Recipients**: none.
- **Retention**: sign-in attempts until the next success or a new password, at most 24 h after the last attempt; container logs (request logs, database connections) 90 days at most, cut by journald on the host whatever the releases (#760; Caddy's access logs follow the same limit, infra repo); token audits 90 days; database access log 12 months; admin journal: ids only, kept for the life of the service (pseudonymous; a deleted user's id points to nothing). Logs are never in backups.

## 5. Invitations

- **Purpose**: let the admin invite a friend by email, or by a link he shares himself (#1693); sign-up is by invitation only (ADR 0010).
- **Legal basis**: legitimate interest of the admin and the invitee (an invitation the invitee is expecting).
- **Data**: the name the admin typed and a hash of the invitation code; the invitee's email, typed by the admin, or for a shared link (a first name only) by the invitee.
- **Recipients**: email processor.
- **Retention**: the code is valid 7 days; an invited user who never signs up, or a shared link nobody used, is deleted with its invitations 30 days after the last code expired (`ExpiredInvitationsJob`, daily, #759), or earlier when the admin cancels it.

## 6. Backups

- **Purpose**: restore the service after a loss.
- **Legal basis**: legitimate interest and Art. 32 (availability and resilience).
- **Data**: a nightly encrypted dump of the whole database (all of the above except logs), and the vault's files (#789), already encrypted with each user's own key.
- **Recipients**: the backup storage processor (EU, encrypted before it leaves the server, key held by the owner).
- **Retention**: 7 daily, 4 weekly, 12 monthly copies (ADR 0001 § 7); a deleted account disappears from the last copy after 12 months. Restoring a backup re-applies deletions made since (see [`rights.md`](rights.md#erasure-and-restores)).

## 7. Counters of the trial (testers only)

- **Purpose**: know which testers use Capi, for how long and what stops them, to fix it before opening further (#1523).
- **Legal basis**: legitimate interest (Art. 6(1)(f): improving a free service with the people who agreed to try it). Told on the sign-up page and in Réglages › Confidentialité; **a tester refuses at any time with one switch** (Art. 21), which deletes what was counted with their name.
- **People concerned**: only the users the admin marks as testers (`users.tester_since`); nobody else is counted.
- **Data**: since when they are a tester, whether they refused; per day, the seconds Capi was in front of them and the kind of device (iPhone app, web on a phone, web on a computer); per day, what stopped them, on which page and why, from closed lists (`usage_blocks`). Per week, without any name or identifier: how many testers opened a page or did a gesture (`usage_counts`). Never an amount, a balance, a label, a file, a typed text, a bank or a time of day (checked by the database). On the tester's own device: the names of the pages and gestures already counted this week.
- **Recipients**: the admin of the instance. No processor, no outside service.
- **Retention**: 3 months with a name, 13 months for the weekly counts, deleted every night (`UsageRetentionJob`); deleted with the account, by a refusal, or when the admin takes them off the testers; then backups up to 12 months.

## 8. Feedback of the testers

- **Purpose**: let a tester show and say what is wrong or missing in Capi, so that it gets fixed (#1685).
- **Legal basis**: legitimate interest (Art. 6(1)(f)); nothing is sent unless the tester writes it and presses « Envoyer », after seeing the picture.
- **People concerned**: only the users the admin marks as testers.
- **Data**: their first name, the kind of remark, their words, a picture of the page they were on (amounts and names of expenses hidden; what they cover by finger is painted over on the device before sending), the page's name, the version, the kind and model of device. From an answer of the assistant (#1715): the question they asked and what they expected, read and changed before sending; never the answer, never a picture (checked by the database). The picture's metadata is dropped. Words and picture are encrypted at rest (`DATA_ENCRYPTION_KEYS`), never logged.
- **Recipients**: the admin of the instance. While they leave « Claude lit les retours » on (#1701), Anthropic too, when the controller asks their Claude about it: the words, the kind, the page and the device, and the counts of entry 7, **without a first name, an identifier or the picture** ([processors](processors.md)).
- **Retention**: until 90 days after the admin settles it, deleted every night (`FeedbackRetentionJob`), or at once by the admin; deleted with the account; then backups up to 12 months.

## 9. Messages at the next opening

- **Purpose**: tell the users something about Capi at their next opening, only to those it concerns (#1850).
- **Legal basis**: performance of the terms (Art. 6(1)(b)): news of the service itself, never advertising.
- **People concerned**: every user.
- **Data**: what tells whom a message is for: whether they are a tester, whether they have a « Code anti-oubli », the first time they opened the phone app (`users.app_opened_at`), whether they came in the last 14 days; then the messages they were shown, the last day and whether it is done. For the invitation to « Saisie automatique » (#1866): whether an operation exists and whether a payment already came by Apple Pay, never what they hold; how many times it was shown, the last day, and whether it was accepted. Nothing of their money. The message itself, with its picture, is the admin's and about Capi, never about a person.
- **Recipients**: the admin of the instance, who sees these facts beside a first name when choosing people, and only the number of those who saw a message. No processor.
- **Retention**: a message and who saw it, 90 days after its end, deleted every night (`AnnouncementRetentionJob`); the invitation's row, as long as the account; all deleted with the account; then backups up to 12 months.

## Not processed

- No outside analytics, no tracking across sites, no advertising, no profiling, no automated decision with legal or similar effect (automatic categorization is a suggestion the user corrects).
- No cookie other than the session cookies, and, while « Voir un exemple » is open, a pass that names nobody (#1538, [example](../domain/example.md)); all strictly necessary (no consent banner needed, Art. 82 of the French Data Protection Act). The phone app keeps the same cookies in the phone's Keychain, out of its backups, and removes them at sign-out (#1332).
- The crypto price API receives asset ids and the asset search text only: no personal data.
- The securities' price API (EODHD, #1656, #1658) receives ISINs and tickers only, and only for the controller's own account.
- Claude, ChatGPT and Gemini (the MCP connectors, ChatGPT since #1055, Gemini since #1056) receive data only when the user connects them, at the user's request, under the user's own agreement with Anthropic, OpenAI or Google: none is Capi's processor.
