# ADR 0011 — Hiding users' data from the server's operator

- **Status**: Accepted (2026-12-04)
- **Date**: 2026-12-04
- **Issue**: #596 (milestone M17 Passage en public, under #554), to be decided before go-live #579. ADR 0010 stays reserved for #564 (Capi on the public internet).

## Context

With several users (ADR 0009 §7), whoever runs the server, today the owner as root on the VPS, can read every user's data: the database, the backups, and the code that holds the keys. RLS stops the app, not the database superuser.

For the friends version (M16) the owner chose « niveau 1 » on 2026-11-27: application-level encryption with a **server-side key** (#569) for the most sensitive columns (wallet keys and addresses, TOTP secrets, contact match labels, free-text notes), encrypted backups, and transparency (no admin screen shows anyone's data, the admin account holds no data, #704, and the privacy notice #552 says what the operator can do). That protects a stolen disk, a backup or a raw dump. It does not hide anything from the operator, because the key is on the server.

For a public Capi, strangers must trust the operator. The owner said (2026-12-04, #704) he wants users' data not to be readable in clear by the admin or the operator. This ADR decides how far Capi goes.

What the server does today with the data, and so what any stronger level must keep working:

- **Search**: `ILIKE` on `raw_label` and `merchant` in Postgres (`transactions.service.ts`).
- **Import**: categorization rules match labels; the dedupe hash folds the raw label (`imports/dedupe/dedupe.ts`); probable duplicates compare label tokens. Imports always run while the user is signed in.
- **Statistics, budgets, forecast, month close, coverage, `transaction_lines`**: SQL on amounts, dates, kinds and categories, never on labels.
- **Jobs without the user** (`asOwner` / `outsideRequest`): wallet sync (reads wallet addresses, writes movements with labels), crypto daily close, expected charges, notifications (whose text never carries a label or an amount, #721).
- **Access tokens** (MCP): read and some writes with no password at hand.
- **Shared objects** (#561, #562, #705): each member writes copies into shared tables that the other member reads.
- **Account recovery**: « mot de passe oublié » by email (#733) keeps every row.

## Options

|                                           | What the operator can still read                                                 | Main cost |
| ----------------------------------------- | -------------------------------------------------------------------------------- | --------- |
| **A. Level 1 + an access log**            | everything, but every direct database access is recorded and shown               | small     |
| **B. Level 2, per-user key on free text** | amounts, dates, categories, accounts; not labels, notes, names, wallet addresses | medium    |
| **C. Level 2 on everything**              | almost nothing, but the server can no longer compute                             | rewrite   |
| **D. End-to-end, local-first**            | nothing (as long as the served code is honest)                                   | rewrite   |

### A. Level 1 + operator access log

Keep #569. Add what makes the operator's access **visible** rather than impossible: the API and the migrations connect with their own roles; any other connection to the production database (psql, a dump outside the backup job) is logged with `log_connections` and `pgaudit` on the superuser and sent off the VPS; the privacy notice and a « Transparence » line in Réglages say what was accessed and when. This is what most hosted finance apps promise (an operator who could read but commits not to), with a log on top.

- Keeps everything working; a few days of work, mostly infra.
- The operator can still read, and as root could switch the log off: it is a deterrent and a promise, not a lock.

### B. Level 2: a per-user key for free text

Each user gets a **data key** that the server never stores in clear. It is wrapped by a key derived from the password (Argon2id) and, where the browser supports it, from a passkey (WebAuthn PRF), and by a **recovery key** shown once at sign-up. At sign-in the server unwraps the data key and keeps it only for the session, wrapped by a secret held in the session cookie: between requests, and while the user is signed out, the server cannot read.

Encrypted with it: transaction labels and merchants, notes, contact names, envelope and goal names, and wallet addresses and keys (moved up from level 1). Not encrypted: amounts, dates, kinds, categories, accounts, so statistics, budgets, the forecast, coverage and `transaction_lines` stay SQL.

Each user also gets a **key pair**: the public key stays on the server so that jobs can _write_ labels they cannot read (wallet sync, expected charges), which the user's next request re-encrypts with the data key.

What changes:

- **Search** runs in the API on the user's decrypted rows (a few thousand per user), or on a keyed blind index of label tokens; no more `ILIKE` in SQL.
- **Rules and dedupe** run at import, while the user is signed in; the dedupe hash becomes an HMAC under the data key, so identical rows still match and the operator cannot test guesses.
- **Wallet sync** needs addresses: it runs only while the user has a session, or the user accepts that their addresses stay level 1 (a per-wallet choice).
- **Access tokens** (the local MCP's token and the remote MCP's OAuth grant, ADR 0003) carry their own wrapped copy of the data key, so Claude keeps every use case on every device where the connector is set up; revoking the token destroys the copy.
- **Shared objects** get a shared key per object, wrapped for each member's public key.
- **Forgotten password** without the recovery key loses the encrypted text (labels show « illisible »), never the amounts. The reset email says so before anything happens.
- **Admin, support, the integrity checks and the morning logs** never had the labels; nothing changes there.

Limits, said plainly: amounts, dates and categories stay readable, and an operator who **changes the code** can capture the next sign-in. B hides data at rest and from a curious operator, not from a malicious one.

Rough size: a new crypto module, a key ceremony at sign-up and sign-in, a migration to encrypt existing rows on each user's next sign-in, recovery screens, search moved out of SQL, tokens and shared objects re-keyed. Several weeks, spread over 5 to 7 issues.

### C. Level 2 on everything

B plus amounts and dates. Every statistic, budget, forecast, month report and coverage check is computed in SQL today; they would all move into the API on decrypted rows at each request, and every job that reads amounts (expected charges, crypto daily close, notifications thresholds) would need the user present. It costs nearly as much as D while still trusting the served code. Rejected below.

### D. End-to-end, local-first

The phone and the browser hold the data and the key; the server stores and syncs ciphertext (Actual Budget's model: optional end-to-end encryption, key from a password, data processed on the device). Every computation moves to the client, the MCP server and the jobs can no longer read anything, and sharing needs a key exchange. The server still serves the code, so an operator who changes it can still read. It is a different product.

## Decision

**A now, B before go-live** (chosen by the owner on 2026-12-04, after checking that Claude keeps every use case on every device: B4):

1. **A** is cheap and useful whatever comes next: do it with #569, before the first friends (#743).
2. **B** is the one level that matches what the owner asked (labels, notes and names unreadable by the operator) without rewriting the computations. Build it before #579, in epic #744: #745 key ceremony and recovery key; #746 encrypted columns and re-encryption at sign-in; #747 search, rules and dedupe; #748 tokens and remote MCP grants; #749 jobs and the wallet sync choice; #750 shared objects. The privacy notice (#552) follows.
3. **C and D are rejected**: the cost of moving every computation to the client or the API is out of proportion with what they add over B, and both still trust the served code.

If the owner chooses A alone, the privacy notice says plainly that the operator can read every user's data, and that every access is logged.

### Alternatives rejected

- **Postgres-side encryption (pgcrypto, TDE)**: the key passes through the server and the database, so it is level 1 again.
- **Only the passkey (PRF) as the key**: support is still uneven (cross-device flows, some browsers), and a lost device would lose the data. PRF is one wrapper among others, never the only one.
- **Encrypting the dedupe hash input without a key**: a plain hash of a label is guessable from a list of common merchants; it has to be keyed.

## Consequences

- Whatever the choice, #552 (privacy notice) is updated, and the rule « the admin account holds no data » (#704) stays.
- With B: a new non-negotiable rule in CLAUDE.md (« free text is encrypted with the user's key; the server never stores that key in clear »), a database rule that refuses clear text in those columns, and the isolation suite extended to check that a raw dump shows no label.
- With B, a lost password **and** a lost recovery key means lost labels: the UI must make the recovery key hard to skip.
- GDPR (#571): the operator remains the controller; encryption is one of the measures Art. 32 cites, not an obligation, so neither choice is forced by law.
