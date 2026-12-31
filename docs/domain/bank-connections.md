# Bank connections

A bank account read through a provider instead of a file ([ADR 0014](../adr/0014-bank-connections.md), epic #1309). `apps/api/src/bank-connections/`.

## In short

- **Built**: the `BankConnector` port, its contract spec and the Enable Banking adapter (#1310), a trial command (`bank:try`, [runbook](../runbooks/bank-connection-trial.md)), the connections kept in Capi (#1312) reading an account into an import to confirm (#1313) and the screens (#1314).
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

**From the account's page** (#1524): the row « Source » names the bank that feeds a checking or savings account, and its panel feeds it from a free account of a running consent, or ends the feed to go back to files (everything read stays). A consent that is over leaves the source as it is: the row says « à renouveler », the panel's key renews it, and a file is still accepted meanwhile. Details: [accounts](accounts.md#balance-only-accounts).

## Bringing an account up to date (#1313)

`POST /api/bank-connections/:id/accounts/:connectedAccountId/sync`, session only. A read is an import (`source = 'bank_connection'`) whose rows come from the connector: same dedupe, reconciliation, rules, preview, commit and undo ([imports](imports.md)). It answers with a `state`:

- `to_confirm`, with the pending import. It replaces the account's last read never confirmed. What could not be read is in its `issues`, to type like a file's unreadable line.
- `up_to_date`: the account has every operation already, and no expected charge is missing. No import is made.
- `consent_ended`: nothing was read, the consent must be renewed. The connection is kept as `ended`.
- A provider that refuses or does not answer: 502 or 503, nothing changed.

**Which days.** Whole days up to yesterday (Europe/Paris), from 7 days before `last_read_on`: an operation can be booked days after it was made. A feed that never read starts 7 days before the last day the account's imports cover, never later than the day they were imported (a file may hold a debit booked ahead); an account without imports gets 90 days. When the account already holds operations, the first read goes back as far as the bank gives (90 days), never before the first operation held: those days are compared ([below](#an-account-that-changes-its-source-1526)).

**`last_read_on`** moves when the import is confirmed, or at once when there is nothing to confirm, so an abandoned preview loses nothing. Undoing a read moves it back before the first day of that read: those days are read again. An import's period is the days read, not its rows' (`imports_connection_days`). The pages that compare months count `last_read_on` as known days (`coverage/`), quiet ones included.

**Limits.**

- Days a file brought come back as probable duplicates, left out unless the user says otherwise, and so do a read's days in a file imported after it. The two are matched by account, day and amount first (#1521, [imports](imports.md#imports)): the provider's labels need have nothing in common with the export's, they only choose between several operations of the same amount on the day. So two different payments of the same amount on one day, one known to the file alone and one to the read alone, show as one probable duplicate: « Garder les deux » keeps both. They show again at each read until the 7 days have passed them.
- No running balance comes with the operations, so the continuity check says nothing on them. The account's balance is the last known one plus what follows; importing a statement from time to time checks it. The provider's own balance is not read: which day and which operations it counts is not documented, and was not tried on CIC.
- A read's label is the bank's own words (the remittance information joined), kept as given: it differs from the export's label (a mandate reference after a direct debit's creditor, a town where the export writes a foreign amount, sometimes no merchant at all), so a subscription's expected charge is matched more widely than by equal keys and its row joins the series at the commit (#1522, [imports](imports.md#reconciliation-with-manual-transactions)). Not covered: a card payment worded otherwise, or naming nobody, that comes at another price than expected is asked about (« résilié ? »).
- An operation whose date or label the bank changes between two reads comes back as new or as a probable duplicate. In the preview, never silently.

In code: `BankSyncService` reads and hands over to `ConnectionImports` (`imports/connections/`), which the imports module fills when it starts, so the connections never import the import service.

## An account that changes its source (#1526)

When a bank starts feeding an account that already holds operations, or the first file comes after a bank, the statement to confirm opens on a comparison (`imports/comparison/`). It is stored with the preview as `preview.comparison`, null on every other import, and **it writes nothing**: « Continuer » leads to the usual preview, the one place that confirms. An abandoned one loses nothing (`last_read_on` does not move).

- **The screen** (2026-12-29, the owner's « Pastilles collées »; he refused two crossing circles, two squares joined by a bar, then plain folded rows): a pale blue card (`ComparisonHero`) holds Capi's disc stuck to the bank's (`StuckDiscs`, shared with the [Google link](auth-and-sessions.md); both discs stay white in the dark theme, a bank's logo is made for white), the number of operations in common and a column per month. Under it a pile of cards each (`ComparisonDecks`, his « Piles de cartes » over coloured tiles and tabs): white cards for « À ajouter », « À vérifier » and « Écarts de solde » (« Solde » with a ✓ when every month agrees), with how many and the first ones by name; as many cards show under it as it holds, two at most. A tap opens the lines in a half panel. One hue for all of it: a first version in full blue, amber and navy was « trop coloré », « agressif ». How much blue goes in each surface is `COMPARISON_TINTS` in `@capi/shared/source-comparison`.
- **Months**: those both sides cover and where Capi holds something, newest first. For each: on both sides, only at the new source (what the preview will add), only in Capi.
- **Pairs** are the preview's own decisions (duplicate, probable duplicate, reconciliation), never a rule of their own: what the comparison says is on both sides is what the preview leaves out or merges.
- **Only in Capi**: typed by hand, captured on the phone, or brought by the other source. Listed to be checked, never changed nor deleted. Left out: expected charges (the preview asks about them) and the entries of the last 5 days, which the bank may still book.
- **The balance** agrees when what the known balance moved by equals what the account's operations add up to once the statement is confirmed; the difference otherwise, nothing when no balance is known around the month. The known balances are the file's, or those the account's files left: a bank read gives none.
- **A first read with nothing new** still shows when the two sides differ; when they agree the account is `up_to_date` as usual.
- **Not compared**: two accounts, two banks, and a file after a file. No difference is corrected automatically.

## The screens (#1314)

On Relevés (`components/bank-connections/`), at the top of the pale blue card (#1650, [the page](imports.md#the-relevés-page-540)). Shown only when `available`, or while a connection is left; otherwise the page is the file import alone.

- **A line per bank** (`BankRow`): its logo on a white disc and its name, which open its panel, and one white key: « Mettre à jour », « Choisir le compte » when it feeds none, « Renouveler » once the consent is over (« Accord terminé » in amber under the name). In the last week of the consent only, a card of its own above the accounts' (`RenewCards`, 2026-12-29, over an amber band inside the blue card, which looked like a key and was none) says the bank, « Avant le 3 janv. » and « Renouveler » (the owner found days counted down unreadable; the last day is in the panel too). One tap reads every account it feeds, one after the other, then shows each preview in turn. An account that fails does not lose what the ones before it gave. Before any bank, the accounts' own (`onlyBank`) or « Ma banque », with « Relier ».
- **On the dashboard** (#1831, the owner's « La touche bleue », 2026-12-31; `dashboard/SyncCard`, `bank/SyncKey` in the app): **the first opening of the day reads everything by itself**, every bank that can be read, one after the other, and the wallets on their chains (when Crypto is on). It was a key to press, « Importer » (#1478), back an hour after each read: a read stops at the day before, so a second one the same day has almost nothing to bring. The user is there and still confirms each statement: nothing enters an account by itself.
  - **When** (`@capi/shared/sync-all`, `day-read`): the dashboard is opened, or Capi comes back in front, and this device has not read by itself today. Only what is due is asked for: an account not read up to yesterday, with no statement read today waiting for it, whichever device read it (`banksDue`); a wallet not read today. A read that is cut short or fails is not begun again by itself that day.
  - **The key** keeps one height under the title, so nothing moves: pale « Lecture… », filling as the accounts come; blue « 12 Nouvelles opérations », all the statements that wait counted together, until they are confirmed or thrown away, on every device; « Relevé à valider » when they hold questions only; pale « À jour » until the page is left; pale « Relire la banque » when a bank still has days to give after today's read (it did not answer, or its statement was thrown away). An automatic read that fails says nothing more; one asked for says why. No key with nothing connected or nothing to say: a consent that is over is « À faire »'s to tell.
  - **A press opens the steps** (`import/import-run.ts` `sync`, a bar of segments on each page, `RunSteps`): each statement to confirm on its own page, then `/import/summary` (`SyncSummaryPage`) with one step « Rien de nouveau » for all the accounts read that had nothing, and one step « Placements » for how far each wallet's value moved since its last read (the value before the read against the value after: coins and prices together). A step with nothing to show is left out; « Terminé » goes back to the dashboard. « À jour » opens the summary too when it has a step. A bank that fails does not lose what the others gave; a chain that fails is the Crypto page's to tell.
  - To Enable Banking these reads count as made without the user (no `Psu-*` header is sent, which would hand over the user's address): about 4 a day at many banks, far more than one. « Mettre à jour » on Relevés reads by hand at any time.
- « Relier une autre banque » is in « ⋮ », at the page's end in the app. A file is added beside it as without a bank.
- **Panels**: « Ma banque » (the list, the banks of the user's accounts first), then the bank's own: which account each one feeds, « Renouveler », « Ne plus relier ». A new bank's accounts are guessed only when there is one of the kind on both sides, and saved with the first « Mettre à jour ». The provider gives no account name: two of a kind are numbered.
- **Logos**: a well-known bank shows its logo, served by Capi (`public/banks/`, `bank-logos.ts`), never fetched from a third party; the others keep their initial.
- **The way back** (`/import/bank`, outside the signed-in layout) sends `state` and `code` once, then opens the bank's panel. A phone may come back in its browser rather than in the installed app: signed out there, the user signs in and comes back to the same address (`safeReturnPath`), and the installed app shows the bank when it is looked at again.
- **Asked from the phone app** (#1502): `POST /api/bank-connections` and `…/renew` take `returnTo` (`web` by default, `app`). For `app` the random `state` starts with `app.` (`APP_STATE_MARK` of `@capi/shared/bank-connection`; the whole of it is hashed, no column says where a consent was asked). The bank still sends the user to `<APP_URL>/import/bank`: that page sees the mark before it asks for a sign-in and hands `state` (and `code`, absent when the bank refused) over to `capi://import/bank` (`appReturnUrl`, `AppReturn`: « Retour à Capi… » and the link « Ouvrir Capi »). The app, which opened the bank in its sign-in sheet, calls `finish` with its own session. So one redirect URL at the provider serves both, and the browser never needs a session for a consent the app asked. The app's screens: [Relevés in the app](mobile/statements.md#relevés-1343).
- **Demo bank** (`demo/demo-bank.connector.ts`): staging and previews (the `_staging` database named by `DEMO_STAGING_DATABASE`, `isDemoDatabase`) get a made-up provider that asks nothing and sends straight back, and a demo connection that ends 5 days after the seed. One operation of the current account is left unconfirmed when a read reaches today, so the statement's page shows its « en attente » row. Just after the files' last day it brings a repayment and a subscription the demo data knows, so the page asks about both (#1833). A feed's first read also replays the operations the account's files brought (`demo/demo-history.ts`), a few left out and a few added, so a change of source has something to compare. Never on `finances`.

## A consent about to end (#1315)

`consentsToRenew` lists the consents that end within 7 days (Europe/Paris) or are over, only those that feed an account not archived: nothing stops when another one ends. Two things read it, so they never disagree:

- **« À faire »** (`bank_consent`), one line per connection with its bank and last day, until renewed or ended by the user. « Renouveler » goes to the bank's page ([À faire](todo.md)).
- **The notification** « Connexion à la banque » (`notifications/alerts/bank-consent-alerts.ts`, on by default, on the phone): once a week before, once when over. A consent that runs out during the day is told the next morning; one the provider says is over, at the next check. The text says when, never which bank or account. Renewed while it waits for the quiet hours or the digest, it is dropped.

Capi never renews by itself: the bank requires the user.

## Changing provider

A new adapter that passes `testing/bank-connector-contract.ts`, its key in `bank-connections.config.ts`, a new consent, then the feed moved. Both run side by side meanwhile. No migration: `provider` is any adapter's id.

An operation takes the date the bank's own export gives it (Enable Banking's operation date, not its booking date); its label is often worded differently, so a day already imported from a CSV comes back as probable duplicates ([trial](../adr/0014-bank-connections.md#result-of-the-trial-2026-12-23)).

## Setting a provider up

On the server, for Enable Banking, all three or none (the API refuses to start otherwise):

1. In its control panel, add `<APP_URL>/import/bank` to the application's redirect URLs.
2. In the server's `.env`: `ENABLE_BANKING_APPLICATION_ID` (the name of the `.pem` file), `ENABLE_BANKING_PRIVATE_KEY` (`base64 < <id>.pem | tr -d '\n'`) and `ENABLE_BANKING_USER_EMAIL` (the Capi account's email). Never in the repository or a conversation.
3. Redeploy.
