# ADR 0014 — Bank connections: one connector port, the provider swappable

- **Status**: Accepted. The direction is the owner's (2026-12-23): start with a free provider on his own account, then move to the most used provider with the best paid offer. The trial (#1311) is a go: see [Result of the trial](#result-of-the-trial-2026-12-23).
- **Date**: 2026-12-23
- **Issue**: #1310 (epic #1309, milestone M14 Imports & pages)

## Context

Statements are imported by hand, so the current month is often partial. On 2026-12-11 the owner refused bank aggregators as unstable and chose to capture payments on the phone (#1023). He now wants a connection as well, free to begin with, on one condition: changing provider later must be easy.

What was found on 2026-12-23, from web pages and not from a test:

- **Enable Banking** (Finland, reads accounts under PSD2) is free for one's own accounts: a production application is « restricted » to the accounts [linked to it by hand](https://enablebanking.com/docs/api/linked-accounts/), for evaluation or individual non-commercial use. Serving anyone else needs a contract, [priced on volume with a monthly minimum](https://enablebanking.com/docs/faq).
- It [covers CIC](https://enablebanking.com/docs/markets/fr/). BoursoBank was not confirmed.
- The bank decides how long a consent lasts, [180 days for most](https://enablebanking.com/docs/faq), and many banks allow 4 reads a day when the user is not there, and only the last 90 days once about an hour has passed since the consent.
- Its [terms](https://enablebanking.com/) (version of 2026-01-09, read in full) allow personal use on one's own accounts and bar using the control panel or the API through « bots » or « other automated devices or mechanisms », without settling whether a scheduled sync is one.
- **Powens** and **Bridge** look strongest on French banks. Neither publishes a price. An earlier study found CIC savings accounts blocked for aggregators such as Powens since late 2024.
- GoCardless takes no new customers.

## Decision

1. **One port, `BankConnector`** (`apps/api/src/bank-connections/bank-connector.ts`): list the banks, start and finish a consent, read the booked operations of an account over whole days, end the consent. One adapter per provider, in its own folder. No provider name, id, error text or type crosses the port. This is the shape file formats already have (`FileReader`, #974).
2. **A contract spec every adapter passes** (`testing/bank-connector-contract.ts`). Changing provider is a new adapter that passes it, plus a new consent.
3. **What stays ours**: the operations, once read, are Capi's rows (`ParsedRow`) and take the path of an import: dedupe, reconciliation, rules, preview, undo. A provider's reference for an operation is not part of its identity, so history survives a change of provider. Categories computed by a provider are not read.
4. **Read strictly**: only booked operations; pending ones still change or vanish. An operation in another currency, without a date, a label or a direction is counted and reported, never guessed and never dropped silently. Amounts go from text to cents without a float.
5. **The preview stays**. A sync proposes and the user confirms, as with a file. Skipping it is a later choice of the owner (#1316).
6. **A button before a schedule**. The user asks for the update, which stays clear of the doubt on the terms and of the 4 reads a day. A daily sync waits for the provider's written yes, or for the paid provider (#1316). Since 2026-12-31 (#1831, the owner's choice) the first opening of the day reads by itself, the user in front of Capi, once a day: still no job without them (#1316).
7. **Secrets**: the provider's key is a server secret; consent and account references are encrypted columns (#1312). Capi never sees a bank password: the user signs in on the bank's page. Logs carry a reason and the provider's error code only.
8. **File import stays**, for what no connection covers (savings, life insurance, PEA) and for the day a provider fails.
9. **Try before building**: a command run on the owner's computer reads his current account once, compares it with a CIC export through the real dedupe and prints counts ([runbook](../runbooks/bank-connection-trial.md)). The tables and the screens (#1312 to #1315) waited for its result.

### Changing provider

1. Write the adapter and pass the contract spec.
2. Set the new provider's key; both can run side by side.
3. The user gives their consent again: no provider can hand over another's.
4. The account's feed moves to the new connection. An overlap of a few days goes through dedupe; if the new provider words its labels differently, those days show as probable duplicates, once.
5. End the old consent and remove its key.

### Result of the trial (2026-12-23)

The owner's CIC current account, 2026-06-23 to 2026-11-18, against the CIC CSV export of the same days (counts on #1311):

- All 343 rows of the export are in the connection, and all 347 operations of the connection are readable. The history given goes back six months.
- **The provider gives three dates.** Its operation date is the export's « Date » and its value date the export's « Date de valeur », on 126 of the 126 operations that could be paired for sure. Its booking date is a day later on 35 of them. Dated by the booking date, 93 operations would have come in twice; by the operation date, **none**. The adapter uses the operation date.
- **The labels differ**: 69 operations match the export exactly, 278 as probable duplicates. So an account's connection starts after its last imported day, with a short overlap the user confirms once (#1313).
- **No running balance** on the operations: the continuity check cannot run on synced rows, and #1313 needs another check of the balance.

Not known yet: whether an operation read again weeks later keeps its date and label, which « syncing twice creates nothing » (#1313) depends on.

### Alternatives rejected

- **Calling Enable Banking straight from the import service**: the fastest start, and the rewrite the owner wants to avoid.
- **Starting with Powens or Bridge**: a contract and a price before knowing that a connection is useful.
- **Scraping** (Woob, Kresus): needs the bank password and breaks when the bank's site changes.
- **Identifying an operation by the provider's reference**: not given by every bank, and lost with the provider.

## Consequences

- The free provider is for the owner's own accounts only. Opening connections to invited users means a contract first (#1317).
- The main risk is the labels: if the provider words them differently from the CIC export, days already imported come back as probable duplicates or as new rows. The trial measured it before anything was stored.
- « Nothing connects to a bank » stops being true in the GDPR documents the day a connection is stored; #1312 updated them. The trial changes nothing there: it runs on the owner's computer, on his own data.
- A consent ends and must be given again; the user is told before (#1315).
