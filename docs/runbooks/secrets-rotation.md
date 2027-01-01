# Secrets and their rotation

Every secret of the production server, where it lives, and how to change it (#569). All of them are in `/srv/capi/.env` (mode `600`, owned by `deploy`); a copy of each lives in the owner's password manager. Staging and previews have their own, and hold demo data only.

## In short

- **`DATA_ENCRYPTION_KEYS`** encrypts the most sensitive columns ([privacy](../domain/privacy.md)). Losing it loses those columns: keep it in the password manager and **never in the same place as the database backups**.
- A rotation adds a new key **in front** and keeps the old one behind it until the deploy has re-encrypted everything; then the old one is removed.
- Each rotation below ends with a check. Rehearse it on staging first.

## The secrets

| Secret                               | Used by                             | Changing it                                                |
| ------------------------------------ | ----------------------------------- | ---------------------------------------------------------- |
| `DATA_ENCRYPTION_KEYS`               | API, `migrate` (encryption at rest) | re-encrypts the columns at the next deploy; nobody notices |
| `JWT_SECRET`                         | API (session tokens)                | signs everyone out                                         |
| `POSTGRES_PASSWORD`                  | `db`, `migrate` (owner role)        | short downtime                                             |
| `APP_DB_PASSWORD`                    | API (`capi_app`, #557)              | set on the role by `migrate` at the next deploy            |
| `SMTP_PASSWORD`                      | API (Resend, infra #31)             | emails fail until the new one is in                        |
| `VAPID_*` or the `web_push_keys` row | API (Web Push, #721)                | every phone must allow notifications again: avoid          |
| `ENABLE_BANKING_PRIVATE_KEY`         | API (bank connections, #1312)       | each bank consent must be given again                      |
| `APNS_PRIVATE_KEY` (+ `APNS_KEY_ID`) | API (the installed app, #1501)      | none: revoke the old key at Apple once the new one is in   |
| `SECURITY_PRICE_API_KEY`             | API (securities' prices, #1656)     | none: prices wait for the next hourly run                  |
| Tailscale keys, restic password      | server (infra repo)                 | see the infra repo's runbooks                              |

## `DATA_ENCRYPTION_KEYS`

Format: `<id>:<base64 of 32 bytes>`, separated by commas. The **first** key encrypts; every key listed may decrypt. Ids are 1 to 16 lowercase letters or digits; `deploy.sh` writes the first one as `k<date>` when the variable is empty.

What the app does with it: every value of an encrypted column reads `enc:v1:<key id>:…`. At each deploy, `migrate` (`apps/api/src/database/encryption-sweep.ts`) encrypts whatever is still in clear or under another key than the first, recomputes the wallet keys' hashes, then validates the `<table>_<column>_encrypted` checks. It prints counts only.

### Rotate it

1. On staging first, then production. Make the new key:
   ```bash
   printf 'k%s:%s\n' "$(date -u +%Y%m%d)" "$(openssl rand -base64 32)"
   ```
2. Copy it into the password manager.
3. In `/srv/capi/.env`, put it **in front**: `DATA_ENCRYPTION_KEYS=<new>,<old>`.
4. Redeploy the running version (`deploy.sh` with the current tag): `migrate` prints `N value(s) encrypted (#569).`
5. Check nothing is left under the old key:
   ```bash
   cd /srv/capi && docker compose --profile migrate run --rm migrate node dist/database/encrypt.js
   ```
   Each line must show the new id only (counts, never values).
6. Remove the old key from `.env` and from the password manager after the next backup, then redeploy once more.

If the API refuses to start with « encrypted with key « x », which DATA_ENCRYPTION_KEYS does not give », a key was removed too early: put it back behind the current one and redeploy.

### If the key leaks

Rotate it as above at once. Old backups stay readable with the old key: whoever has both a backup and the old key can read them, so treat that backup as exposed.

## `JWT_SECRET`

`openssl rand -hex 32`, replace in `.env`, redeploy. Every session ends; passkeys and passwords keep working. The recovery codes of the second step are kept under a key drawn from it (#1751): the unused ones stop working, so each account with an authenticator app renews them in Réglages › Sécurité (the email code and the app still sign in). Check: sign in again on the phone.

## Database passwords

- `APP_DB_PASSWORD`: empty the line in `.env` and redeploy: `deploy.sh` draws a new one and `migrate` sets it on `capi_app`.
- `POSTGRES_PASSWORD`: change the role's password first (`docker compose -p capi exec db psql -U "$POSTGRES_USER" -c "\password"`), then the line in `.env`, then redeploy. Check: `/api/health` is green.

## SMTP

Create a new API key at the provider (Resend), put it in `SMTP_PASSWORD`, redeploy, then revoke the old key. Check: send yourself a password reset.

## Bank connections

`ENABLE_BANKING_PRIVATE_KEY` is the application's `.pem` file in base64 on one line. End the connections in Capi first: a consent belongs to its application. Make a new application at the provider, set its id and key, redeploy, delete the old application, then connect the bank again ([bank connections](../domain/bank-connections.md#setting-a-provider-up)).

## Rehearsal

Once on staging (`/srv/capi-staging`), in this order: `DATA_ENCRYPTION_KEYS` (steps 1 to 6), `JWT_SECRET`, `APP_DB_PASSWORD`. Note the date in #569.
