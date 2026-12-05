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

## Per-user data key (#745)

Each user has a data key the server never stores in clear (ADR 0011 B1): wrapped by their password, passkeys (PRF) and recovery key, and held by a session only wrapped by its cookie's secret. The document vault (#789) is the first thing encrypted with it: each PDF by its own key, wrapped by the data key, so a file, a title or a backup is unreadable without the user ([vault](documents.md)); labels and notes follow with B2 (#746). [Details](data-key.md).

## GDPR (#571)

The register, processors, impact assessment, breach procedure and users' rights are in [`docs/gdpr/`](../gdpr/README.md). The users read the public pages `/confidentialite` (privacy policy) and `/conditions` (terms and legal notice), linked from sign-in, sign-up and Réglages › Vos données ici; their text is in `apps/web/src/components/legal/` and changes in the same PR as the behaviour it describes (bump `LEGAL_UPDATED_ON`).

## The operator's database accesses (#743)

[ADR 0011](../adr/0011-hiding-data-from-the-operator.md), option A: whoever runs the server can read the database (level 1, #569), so every direct access is **visible**.

- **Postgres logs every sign-in** (`log_connections`, `log_disconnections` on the `db` service of `docker-compose.prod.yml`): role, database, application name, never a statement or a value. The infra repo ships these lines off the server, where root on the VPS cannot rewrite them silently: that copy is the reference.
- **The login event trigger** `database_access_on_login` (Postgres 17, migration `database_access_log`) writes one row in `database_accesses` per sign-in that is not the API's (`capi_app`): when, which role, and a kind from the application name: `deploy` (`capi-migrate`, set by `migrate.ts`, `seed.ts`, `seed-demo.ts`), `backup` (`capi-backup`, the infra backup job), `dump` (`pg_dump`, `pg_dumpall`), else `direct`; the `db` healthcheck (`pg_isready` every 5 s, `capi-healthcheck`) is not recorded. Never the client address, a statement or a value; 13 months kept. It records only where `capi_app` can sign in (production, staging, previews), never in dev or the specs. It never refuses a sign-in: an error only skips the row.
- **Users see it** in Réglages › Vos données ici › « Transparence »: the `direct` and `dump` rows of the last 12 months, date and kind only (`GET /api/transparency/database-accesses`). Deploys and the nightly backup are not shown. The notice's « Personne d'autre » line says the operator can read the data and that every access is shown there.
- **Limits, said plainly**: root can switch the trigger off (`event_triggers = off`, `ALTER EVENT TRIGGER`), delete rows or set a misleading application name. The in-app list is a promise and a deterrent; the shipped log shows such a sign-in anyway. pgaudit (which tables were read) needs a Postgres image of our own: follow-up issue.
- `capi_app` may read `database_accesses` and never write it (`ensureAppRole` revokes the writes on every deploy); a row is never changed (trigger).
