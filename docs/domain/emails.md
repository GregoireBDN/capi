# Emails

How Capi sends email (#677): the verification link at sign-up, the password reset link, the invitations (#546), the admin's test email, and soon notifications between users (#580). The look of the templates is #678; the production mailbox, its DNS and credentials live in the infra repo (GregoireBDN/infra#29, #31).

## In short

- **One way out**: every email goes through `EmailService.sendMail(kind, to, { subject, element })` (`apps/api/src/email/email.service.ts`). A new email is a React Email template in `email/templates/` and a `kind` word; it never calls nodemailer itself.
- **HTML and plain text**: both parts are rendered from the same template (`@react-email/render`, `plainText: true`).
- **No image from a URL**: the logo is a PNG (`email/logo.ts`, the mark on its white tile so it shows on a dark page too, rendered from `apps/web/public/brand/capi-icone.svg`) attached inline and shown with `cid:capi-logo`; the invitation has a picture of its own instead (`email/invitation-image.ts`). `email/inline-images.ts` lists them all, and an email carries only those it shows. `APP_URL` is on the tailnet only and Gmail and Outlook block SVG, so a template never loads an image from `APP_URL` or anywhere else (`templates.spec.ts` checks every template).
- **Headers**: `From: Capi <EMAIL_FROM>` (kept as is when `EMAIL_FROM` names its own sender), `Reply-To: EMAIL_REPLY_TO` when set, `Date`, and a `Message-ID` on `EMAIL_FROM`'s domain.
- **Retries**: 3 tries, 1 s then 4 s apart, on transient failures only (no connection, timeout, an SMTP 4xx answer). An authentication failure or a refused address (5xx) fails at once. After the last try the caller gets an `EmailSendError` naming the kind and the error class.
- **Timeouts**: 10 s to connect and greet, 20 s of silence on the socket (nodemailer's default is two minutes).
- **Health never blocked by SMTP**: `/api/health` checks SMTP only when it is configured, within 5 s, and reports a failure as `smtp: { status: 'up', state: 'degraded', error: '<class>' }` with an overall `ok`. `/health` gates container health and deploy rollbacks: a mail outage never rolls back a deploy.
- **Not configured**: without `SMTP_HOST` nothing is sent, `sendMail` answers `skipped` and logs one line with the kind. In production that needs `SMTP_OPTIONAL=true` (#567: staging, previews); otherwise the API refuses to start, since accounts are verified by email.

## Look (#678)

- **One layout**, `email/layout.tsx` (owner's choice « C · Étapes », 2026-12-04): a pale blue page, the Capi mark above a rounded white card, a short centred title and subtitle, numbered steps when there are some, one big full-width button with how long the link lasts under it, the raw link for mail apps where the button does nothing, one small line under the card. Every template but the invitation is built from `EmailLayout`, `EmailText`, `EmailSteps` and `EmailButton`; colours in `email/tokens.ts`.
- **The invitation** (#1666, the owner's choices, 2026-12-29) has a page of its own, to make a friend want the app: on white, « Invitation », the first name in big and one sentence, then one iPhone at 9:41 (the time on Apple's own pictures) with a blue screen, Capi's name in blue rising from behind it and four aligned cards coming out of it (what is left this month, groceries, holidays, a subscription), then the buttons. It says « tu ». **While `TESTFLIGHT_URL` is set it is the testers' email** (they are the owner's friends: « J'aimerais ton avis sur mon app. », signed with the inviting admin's name, « 1. Installer l'app », « 2. Créer mon compte »); without it, one person invites another (« Alex t'invite sur Capi. ») with one button. On a computer (`@media (min-width: 760px)`) the words and the buttons stand on the left and the phone on the right, so the buttons show without scrolling; one column on a phone, in a pane under 600px, and in a mail app that reads neither `@media` nor floats (Outlook 2019 and before on Windows, whose buttons are square). The phone is one PNG on a transparent ground, its amounts made up; the text part has none.
- **Dark mode**: Apple Mail reads `prefers-color-scheme` and gets the dark colours through the `c-*` classes; Gmail ignores media queries and darkens the light colours by itself.
- **Templates**: invitation (who invites, Capi in one line, « Installer l'app » (`TESTFLIGHT_URL`, TestFlight's public link; without it only the next button is there) then « Créer mon compte », which opens the app when it is installed and the website otherwise, valid 7 days), **welcome** (new: sent once an invited friend's account is created, in the background, never delaying the sign-in; three first steps and « Ouvrir Capi »), address verification (24 h), password reset (1 h), the admin's test email. French, a few words, never an amount, a label or a balance.
- **Preview**: `pnpm --filter @capi/api email:preview` (`src/email-preview.ts`; the friends' notices come from `notifications/notice-email-previews.ts`, since notifications sends through email, #1151) writes every template with synthetic data to `apps/api/email-previews/` (git-ignored, the logo from a data URL) with an `index.html`. `templates.spec.ts` snapshots each one, HTML (`templates/__snapshots__/<name>.html`) and plain text, so a change of look shows in the diff.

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

| Variable                     | Default                                       | Meaning                                                                                               |
| ---------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `SMTP_HOST`                  | `localhost` (dev), required in prod           | The SMTP server; empty = no email (prod: only with `SMTP_OPTIONAL`)                                   |
| `SMTP_OPTIONAL`              | `false`                                       | `true`: production may start without SMTP (staging, previews, #567)                                   |
| `SMTP_PORT`                  | `1025` (dev Mailpit), `587` in the prod stack |                                                                                                       |
| `SMTP_SECURE`                | `false`                                       | `true` for implicit TLS (port 465); 587 uses STARTTLS                                                 |
| `SMTP_USER`, `SMTP_PASSWORD` | unset                                         | Credentials, never in the repo                                                                        |
| `EMAIL_FROM`                 | `noreply@capi.app`                            | Sender address (`a@b` or `Name <a@b>`); its domain names the `Message-ID`                             |
| `EMAIL_REPLY_TO`             | unset                                         | Where answers go                                                                                      |
| `TESTFLIGHT_URL`             | unset                                         | TestFlight's public link: the invitation becomes the testers' email, with « Installer l'app » (#1666) |

## Where emails land

- **Dev**: `docker compose up -d` starts Mailpit (SMTP `localhost:1025`, inbox at `http://localhost:8025`): every email lands there, whatever the address.
- **Staging and previews**: no email today (`SMTP_HOST: ''` and `SMTP_OPTIONAL: 'true'` in their compose overrides). #679 sends them to a shared test inbox (infra #30, Mailpit on the tailnet, accepts any address and never relays), so fake users can be tested from the phone.
- **Production**: Resend over SMTP since 2026-12-04 (infra #31), sender `Capi <capi@gbodin.cloud>`; the credentials live in `/srv/capi/.env` only.
