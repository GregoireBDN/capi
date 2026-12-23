# Bank connections

A bank account read through a provider instead of a file ([ADR 0014](../adr/0014-bank-connections.md), epic #1309). `apps/api/src/bank-connections/`.

## In short

- **Built**: the `BankConnector` port, its contract spec and the Enable Banking adapter (#1310), a trial command (`bank:try`, [runbook](../runbooks/bank-connection-trial.md)), and the connections kept in Capi (#1312). **Not yet**: reading operations into an import (#1313), the screens (#1314).
- Capi never sees a bank password: the user signs in on the bank's page. The provider's references are secrets, encrypted (`encryptedText`), never returned, logged or exported.
- **Off without a provider's key.** Enable Banking serves the one account named by `ENABLE_BANKING_USER_EMAIL`: its free use is for one's own accounts. To everyone else it does not exist (`available: false`, 404).
- **An account has one feed**, whatever the provider (`bank_connection_accounts_one_feed`).

## Consents

Session only, never an access token.

- `POST /api/bank-connections` checks the bank in the provider's list, saves a `pending` connection and answers with the bank's page. The random `state` is kept as a SHA-256, good once and for an hour. The bank sends the user back to `<APP_URL>/import/bank`, whose page (#1314) sends `state` and `code` to `POST /api/bank-connections/finish`.
- `POST /api/bank-connections/:id/renew` asks for a new consent on the **same row**: the current one stays until the bank answers, then is ended at the provider. An account is recognised by its `stable_ref` (Enable Banking's `identification_hash`) and keeps what it feeds. Without one it is never guessed: the user chooses again.
- States: `pending`, `active`, `ended` (the provider said so; an `active` one past `valid_until` reads as `ended`).
- `DELETE /api/bank-connections/:id` ends the consent, then forgets the connection. A provider that does not answer keeps it (503, try again); one that refuses, or is no longer set up, does not (`consentEnded: false`: the user can also revoke it at their bank).
- A provider's failure is a 409 (consent over), 502 (refused) or 503 (no answer), never a 500; the log carries a reason and the provider's code only.
- Deleting one's Capi account ends the consents too, as far as the provider answers. Deleted by the admin, who cannot read them, they lapse on their last day; nothing can use them, their references are gone.

## Feeds

`PUT /api/bank-connections/:id/accounts/:connectedAccountId` with an `accountId`, or null for none. The account must take imports (checking or savings, not « Solde seul », not archived) and be in euros. It is taken from the connection that fed it, with `last_read_on`, in one transaction. No transaction names its connection, so moving or ending one leaves them as they are. An account deleted or turned « Solde seul » is fed no more (triggers).

## Changing provider

A new adapter that passes `testing/bank-connector-contract.ts`, its key in `bank-connections.config.ts`, a new consent, then the feed moved. Both run side by side meanwhile. No migration: `provider` is any adapter's id.

An operation takes the date the bank's own export gives it (Enable Banking's operation date, not its booking date); its label is often worded differently, so a day already imported from a CSV comes back as probable duplicates ([trial](../adr/0014-bank-connections.md#result-of-the-trial-2026-12-23)).

## Setting a provider up

On the server, for Enable Banking, all three or none (the API refuses to start otherwise):

1. In its control panel, add `<APP_URL>/import/bank` to the application's redirect URLs.
2. In the server's `.env`: `ENABLE_BANKING_APPLICATION_ID` (the name of the `.pem` file), `ENABLE_BANKING_PRIVATE_KEY` (`base64 < <id>.pem | tr -d '\n'`) and `ENABLE_BANKING_USER_EMAIL` (the Capi account's email). Never in the repository or a conversation.
3. Redeploy.
