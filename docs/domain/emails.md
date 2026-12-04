# Emails

How Capi sends email (#677): the verification link at sign-up, the password reset link, the admin's test email, and soon the invitations (#546) and notifications between users (#580). The look of the templates is #678; the production mailbox, its DNS and credentials live in the infra repo (GregoireBDN/infra#29, #31).

## In short

- **One way out**: every email goes through `EmailService.sendMail(kind, to, { subject, element })` (`apps/api/src/email/email.service.ts`). A new email is a React Email template in `email/templates/` and a `kind` word; it never calls nodemailer itself.
- **HTML and plain text**: both parts are rendered from the same template (`@react-email/render`, `plainText: true`).
- **No image from a URL**: the logo is a PNG (`email/logo.ts`, rendered from `apps/web/public/logo.svg`) attached inline and shown with `cid:capi-logo`. `APP_URL` is on the tailnet only and Gmail and Outlook block SVG, so a template never loads an image from `APP_URL` or anywhere else (`templates.spec.ts` checks every template).
- **Headers**: `From: Capi <EMAIL_FROM>` (kept as is when `EMAIL_FROM` names its own sender), `Reply-To: EMAIL_REPLY_TO` when set, `Date`, and a `Message-ID` on `EMAIL_FROM`'s domain.
- **Retries**: 3 tries, 1 s then 4 s apart, on transient failures only (no connection, timeout, an SMTP 4xx answer). An authentication failure or a refused address (5xx) fails at once. After the last try the caller gets an `EmailSendError` naming the kind and the error class.
- **Timeouts**: 10 s to connect and greet, 20 s of silence on the socket (nodemailer's default is two minutes).
- **Health never blocked by SMTP**: `/api/health` checks SMTP only when it is configured, within 5 s, and reports a failure as `smtp: { status: 'up', state: 'degraded', error: '<class>' }` with an overall `ok`. `/health` gates container health and deploy rollbacks: a mail outage never rolls back a deploy.
- **Not configured**: without `SMTP_HOST` (allowed in production only) nothing is sent, `sendMail` answers `skipped` and logs one line with the kind.

## Privacy

- **No tracking**: no tracking pixel, no link through a redirector. Every image is the inline logo and every link points at `APP_URL` (`templates.spec.ts`). The relay must not add any either: production sends through **Resend** over SMTP (`smtp.resend.com:465`, `SMTP_SECURE=true`, sender `Capi <capi@gbodin.cloud>`, infra #31), with open and click tracking off on its side; Brevo was dropped because its tracking can't be turned off (#677).
- Logs carry the kind (`verification`, `password-reset`, `test`) and an **error class** only (`smtpErrorClass`: the nodemailer `code` and the SMTP `responseCode`, e.g. `EAUTH 535`), never the recipient, the link, the subject or the body. An SMTP error's `message` and `response` may quote the address (« 550 <ami@…> unknown »): they are never logged, returned or shown. `email.service.spec.ts` checks every log line.
- Links in emails carry single-use tokens; only their SHA-256 is stored (auth, invitations).
- Synthetic addresses only in specs and fixtures (`@exemple.test`, `@example.test`).

## Réglages › Emails (admin)

`/settings/emails`, under « Administration » in Réglages, shown to the admin only: the sender address, whether SMTP is configured, and « Envoyer un email de test », which sends the `test` template to the admin's own address and shows what happened (sent, the SMTP failure in French with its class, or not configured).

- API: `GET /api/email/status` (`{ admin, configured, from }`, the last two only for the admin) and `POST /api/email/test` (403 for anyone else), session only (`@TokenAccess('none')`), 3 tests a minute, outside the owner's transaction (it reads the identity table only and may wait for retries).
- **Admin** is the oldest account until roles land with the invitations (#546, `users.role`, the oldest user backfilled admin); `EmailAdminService.isAdmin` then reads the role.

## Variables

| Variable                     | Default                                       | Meaning                                                                   |
| ---------------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| `SMTP_HOST`                  | `localhost` (dev), unset allowed in prod      | The SMTP server; empty = no email                                         |
| `SMTP_PORT`                  | `1025` (dev Mailpit), `587` in the prod stack |                                                                           |
| `SMTP_SECURE`                | `false`                                       | `true` for implicit TLS (port 465); 587 uses STARTTLS                     |
| `SMTP_USER`, `SMTP_PASSWORD` | unset                                         | Credentials, never in the repo                                            |
| `EMAIL_FROM`                 | `noreply@capi.app`                            | Sender address (`a@b` or `Name <a@b>`); its domain names the `Message-ID` |
| `EMAIL_REPLY_TO`             | unset                                         | Where answers go                                                          |

## Where emails land

- **Dev**: `docker compose up -d` starts Mailpit (SMTP `localhost:1025`, inbox at `http://localhost:8025`): every email lands there, whatever the address.
- **Staging and previews**: no email today (`SMTP_HOST: ''` in their compose overrides). #679 sends them to a shared test inbox (infra #30, Mailpit on the tailnet, accepts any address and never relays), so fake users can be tested from the phone.
- **Production**: Resend over SMTP since 2026-12-04 (infra #31), sender `Capi <capi@gbodin.cloud>`; the credentials live in `/srv/capi/.env` only.
