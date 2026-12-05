# Privacy

What never leaves the owner's hands: real data, logs, analytics, CSV exports. The security side (threat model, audits): [`SECURITY.md`](../../SECURITY.md) and [`docs/security/`](../security/).

## In short

Moved word for word from `CLAUDE.md` by #692, which keeps each rule in a line or two and links here.

- **No real financial data** in the repo, tests, fixtures, issues, PRs or logs. Use only anonymized or synthetic fixtures (fake labels, amounts and account numbers).
- Real bank exports live in the git-ignored `data/` folder at the repo root. Never commit it and never paste its contents anywhere.
- Do not log transaction labels, amounts or balances. Query strings carry the transactions search text (`?q=`) and filters: the API request log keeps the path only (`req.url` without its query, no `query`, `Referer` without its query; `req` serializer in `config/logger.ts`, `common/logging/safe-url.ts`, #181), and so does the `path` of `AllExceptionsFilter` log lines (its error body keeps the URL). Failed database queries carry their bound values (Drizzle's `Failed query: ... params: ...` message, `params`, the Postgres `detail`): the logger's `err` serializer and `logMethod` hook (`apps/api/src/common/logging/safe-error.ts`, wired in `config/logger.ts`) reduce them to the error class, SQL text, Postgres code and object names, and stack frames. Keep them when changing the logger.
- **No third-party analytics or tracking**, on the API or on the web app.
- **Notifications** (#721): a notification's text (push or email) never carries an amount, a balance, a bank label or an account number, only a short title and the page to open; checked in code and by the database ([`notifications.md`](notifications.md)). The push services (Apple, Google, Mozilla) receive the encrypted payload only; logs keep the kind and the HTTP status.
- **Privacy**: the price API only receives asset ids (and the asset search text), never quantities or values. Never log quantities, prices × quantities or values.
- **CSV exports** (the month report, « Mes données » #548 through its identical API copy `common/csv.ts`, any future one) are written with `apps/web/src/lib/csv.ts`: `text()` cells starting with `=`, `+`, `-`, `@`, a tab or a carriage return are prefixed with `'` and quoted (CSV / formula injection, #175), `amount()` cells are integer cents written with a decimal comma and keep their minus sign.
- **Encryption at rest** (#569, ADR 0011 option A): wallet public keys, a contact's bank-label words, every free-text note (`transactions`, `receivables` and their let-go note, `receivable_payments`, `shared_claims.dispute_note`, `crypto_holdings`, `balance_snapshots`, `envelope_movements`, `budgets`, `month_closes`, `recurring_items`) and the server's VAPID private key are encrypted by the API (AES-256-GCM, `common/encryption/field-encryption.ts`, the column as associated data) with a server-side key, `DATA_ENCRYPTION_KEYS`. Postgres holds `enc:v1:<key id>:…` only, which a `<table>_<column>_encrypted` check enforces. It protects a stolen disk, a backup or a raw dump, not data from whoever runs the server (#744 does that). A wallet key stays unique per user through a keyed hash (`public_key_hash`). Read those columns only through Drizzle, never in raw SQL, and never compare or sort them in SQL; a new sensitive column uses `encryptedText()` (`database/schema/encrypted.ts`) with a check in its migration. Rotation and the key's safekeeping: [`secrets-rotation.md`](../runbooks/secrets-rotation.md).

## GDPR (#571)

The register, processors, impact assessment, breach procedure and users' rights are in [`docs/gdpr/`](../gdpr/README.md). The users read the public pages `/confidentialite` (privacy policy) and `/conditions` (terms and legal notice), linked from sign-in, sign-up and Réglages › Vos données ici; their text is in `apps/web/src/components/legal/` and changes in the same PR as the behaviour it describes (bump `LEGAL_UPDATED_ON`).
