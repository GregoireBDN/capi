# Emails

How Capi sends email (#677): the verification link at sign-up, the password reset link, the invitations (#546), the admin's test email, and soon notifications between users (#580). The look of the templates is #678; the production mailbox, its DNS and credentials live in the infra repo (GregoireBDN/infra#29, #31).

## In short

- **One way out**: every email goes through `EmailService.sendMail(kind, to, { subject, element })` (`apps/api/src/email/email.service.ts`). A new email is a React Email template in `email/templates/` and a `kind` word; it never calls nodemailer itself.
- **HTML and plain text**: both parts are rendered from the same template (`@react-email/render`, `plainText: true`).
- **No image from a URL**: the emails are words; the only picture is the invitation's iPhone, a PNG on a transparent ground attached inline (`cid:capi-telephone`, `email/invitation-image.ts`, `email/inline-images.ts`). Gmail and Outlook block SVG and a picture behind a URL tells when an email is read, so a template never loads one from `APP_URL` or anywhere else (`templates.spec.ts` checks every template).
- **Headers**: `From: Capi <EMAIL_FROM>` (kept as is when `EMAIL_FROM` names its own sender), `Reply-To: EMAIL_REPLY_TO` when set, `Date`, and a `Message-ID` on `EMAIL_FROM`'s domain.
- **Retries**: 3 tries, 1 s then 4 s apart, on transient failures only (no connection, timeout, an SMTP 4xx answer). An authentication failure or a refused address (5xx) fails at once. After the last try the caller gets an `EmailSendError` naming the kind and the error class.
- **Timeouts**: 10 s to connect and greet, 20 s of silence on the socket (nodemailer's default is two minutes).
- **Health never blocked by SMTP**: `/api/health` checks SMTP only when it is configured, within 5 s, and reports a failure as `smtp: { status: 'up', state: 'degraded', error: '<class>' }` with an overall `ok`. `/health` gates container health and deploy rollbacks: a mail outage never rolls back a deploy.
- **Not configured**: without `SMTP_HOST` nothing is sent, `sendMail` answers `skipped` and logs one line with the kind. In production that needs `SMTP_OPTIONAL=true` (#567: staging, previews); otherwise the API refuses to start, since accounts are verified by email.

## Look (#678, #1844)

- **One layout for every email**, `email/layout.tsx` (`EmailLayout`), the invitation's look (#1666) given to all of them (the owner, 2026-12-31): on white, one blue word (what it is about), a big title, one sentence, one striking thing, one full-width button, the small print. It replaced the pale blue page and its white card, on which « tu » and « vous » were mixed: **every email says « tu »** (`templates.spec.ts`), and so does its subject. Pieces: `EmailButton` (`pale` for the second of two), `AppSoon`, `EmailNote`; colours in `email/tokens.ts`.
- **The striking thing is type, another one in each email** (he refused drawn objects, then 3D ones): « Prêt. » with a blue dot (welcome, `EmailHuge`), a giant « Oui » that is the button (address to confirm, `EmailHugeButton`), « Pas grave. » (forgotten password), « 15:00 » white on black (account locked, `EmailTimer`), the code itself in giant blue digits, in one piece so that one tap copies it (`EmailCode`), « Reçu. » (test). The iPhone at 9:41 is the invitation's alone (`EmailPhone`).
- **Notifications** (`EmailSentence`): one short sentence in giant letters with its blue dot, from the left on a phone, under the blue word of its family. `notifications/notification-email.ts` writes it from the phone's title and line: the line alone when it says it all (« Budget Courses dépassé »), else the title, then the line in grey. Between friends the sentence stays short (« Alex te demande un remboursement. ») and the expenses come under it like a bill (the owner, 2026-12-31): from the left, each title over its day, its amount on the right (what is left for a request, « sur 48,00 € » when it is a part; what came back for a repayment; the other's word when contested), ten at most, then the total. It reads without opening Capi; « Ouvrir Capi », and « Installer l'app » once `TESTFLIGHT_URL` is set. A title nobody can read when it is sent (encrypted, in a job) says « Une dépense ». A number before a long word has its own line (« 2 », « remboursements à lier »).
- The giant words fit a 360px mail; `@media (max-width: 350px)` makes them smaller on the smallest phones. A new one is looked at from 320px.
- **On a computer** (`@media (min-width: 760px)`) every email keeps its one column, centred and larger; the widest giant word stays under 480px, since a webmail answers `@media` with its window's width, not its reading pane's. Two columns were tried, then refused everywhere (2026-12-31). The invitation's buttons come before its tall iPhone there (`order`), so that they show without scrolling; a mail app that ignores `order` keeps the phone's order.
- **The iPhone app, « bientôt »** (the owner, 2026-12-31): while `TESTFLIGHT_URL` is empty nobody can install the app, so the invitation's button is « Créer mon compte sur le site » and the welcome's « Ouvrir Capi », each followed by « L'app iPhone arrive bientôt », which is not a link. Setting the variable is all it takes: the invitation then has « 1. Installer l'app » and « 2. Créer mon compte » (which opens the app when it is installed), the welcome « Installer l'app ». The page of a link to share does the same ([invitations](invitations.md)).
- **Who invites**: a tester (`users.tester_since`) reads the owner's own sentence, « J'aimerais ton avis sur mon app. », signed with the inviting admin's name; anyone else « Alex t'invite sur Capi. ».
- **Dark mode**: Apple Mail reads `prefers-color-scheme` and gets the dark colours through the `c-*` classes; Gmail ignores media queries and darkens the light colours by itself. The invitation stays white.
- **Words**: French, a few words, never a label or a balance, and no amount but a shared expense's in a friend's email. The welcome is sent in the background once an invited friend's account is created, never delaying the sign-in. How long a link lasts: invitation 7 days, address 24 h, password 1 h, code 10 min.
- **Preview**: `pnpm --filter @capi/api email:preview` (`src/email-preview.ts`; every notification comes from `notifications/notification-email-previews.ts`, since notifications sends through email, #1151) writes every email Capi sends with synthetic data to `apps/api/email-previews/` (git-ignored, the picture from a data URL) with an `index.html`. `templates.spec.ts` snapshots each one, HTML (`templates/__snapshots__/<name>.html`) and plain text, so a change of look shows in the diff.

## Privacy

- **No tracking**: no tracking pixel, no link through a redirector. Every image is an inline attachment and every link points at `APP_URL` (`templates.spec.ts`). The relay must not add any either: production sends through **Resend** over SMTP (`smtp.resend.com:465`, `SMTP_SECURE=true`, sender `Capi <capi@gbodin.cloud>`, infra #31), with open and click tracking off on its side; Brevo was dropped because its tracking can't be turned off (#677).
- Logs carry the kind (`verification`, `password-reset`, `invitation`, `welcome`, `test`) and an **error class** only (`smtpErrorClass`: the nodemailer `code` and the SMTP `responseCode`, e.g. `EAUTH 535`), never the recipient, the link, the subject or the body. An SMTP error's `message` and `response` may quote the address (« 550 <ami@…> unknown »): they are never logged, returned or shown. `email.service.spec.ts` checks every log line.
- Links in emails carry single-use tokens; only their SHA-256 is stored (auth, invitations).
- Synthetic addresses only in specs and fixtures (`@exemple.test`, `@example.test`).

## Test email (admin)

The API lets the admin check that emails leave: `GET /api/email/status` (`{ admin, configured, from }`, the last two only for the admin) and `POST /api/email/test` (sends the `test` template to the admin's own address and answers `sent`, `failed` with the SMTP error class, or `not_configured`; 403 for anyone else). Session only (`@TokenAccess('none')`), 3 tests a minute, outside the owner's transaction (it reads the identity table only and may wait for retries).

- **Its screen** is the « Emails » row of Réglages › Utilisateurs (#560, admin only, `EmailsSheet`): the sender, whether SMTP is set up, « Envoyer un email de test » and the outcome in a few French words with the SMTP class (`smtp-error.ts`). Each test is a line of the admin's journal.
- **Admin** is an active account with `users.role = 'admin'` (#546), the same rule as `AdminGuard`.

## Variables

| Variable                     | Default                                       | Meaning                                                                                                      |
| ---------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `SMTP_HOST`                  | `localhost` (dev), required in prod           | The SMTP server; empty = no email (prod: only with `SMTP_OPTIONAL`)                                          |
| `SMTP_OPTIONAL`              | `false`                                       | `true`: production may start without SMTP (staging, previews, #567)                                          |
| `SMTP_PORT`                  | `1025` (dev Mailpit), `587` in the prod stack |                                                                                                              |
| `SMTP_SECURE`                | `false`                                       | `true` for implicit TLS (port 465); 587 uses STARTTLS                                                        |
| `SMTP_USER`, `SMTP_PASSWORD` | unset                                         | Credentials, never in the repo                                                                               |
| `EMAIL_FROM`                 | `noreply@capi.app`                            | Sender address (`a@b` or `Name <a@b>`); its domain names the `Message-ID`                                    |
| `EMAIL_REPLY_TO`             | unset                                         | Where answers go                                                                                             |
| `TESTFLIGHT_URL`             | unset                                         | TestFlight's public link: « Installer l'app » in the invitation and the welcome (#1666); empty = « bientôt » |

## Where emails land

- **Dev**: `docker compose up -d` starts Mailpit (SMTP `localhost:1025`, inbox at `http://localhost:8025`): every email lands there, whatever the address.
- **Staging and previews**: no email today (`SMTP_HOST: ''` and `SMTP_OPTIONAL: 'true'` in their compose overrides). #679 sends them to a shared test inbox (infra #30, Mailpit on the tailnet, accepts any address and never relays), so fake users can be tested from the phone.
- **Production**: Resend over SMTP since 2026-12-04 (infra #31), sender `Capi <capi@gbodin.cloud>`; the credentials live in `/srv/capi/.env` only.
