# Per-user data key (ADR 0011 B1, #745)

Each user gets a **data key** that the server never stores in clear: the first step of [ADR 0011](../adr/0011-hiding-data-from-the-operator.md) option B. B1 makes and keeps the key; the document vault (#789, [documents](documents.md)) is the first to use it, and B2 (#746, [below](#labels-notes-and-names-under-the-key-b2-746)) encrypts labels, notes and names.

## In short

- **Data key**: 32 random bytes per user, made at their first sign-in that can keep it: a password, or a passkey that gives a WebAuthn PRF output. An admin account has none (#704, `user_keys_not_for_admins`).
- **Key pair**: X25519 per user, the public key in clear in `user_keys` (jobs B5, sharing B6), the private key wrapped by the data key.
- **Wrappers** (`user_key_wrappers`): the data key wrapped (AES-256-GCM, `uk:v1:`) once per way in, each bound to its user and purpose:
  - `password`: Argon2id (19 MiB, 2 passes, `@noble/hashes`, ~0.35 s), params stored with the wrapper; it runs on worker threads, never the API's main thread (`common/encryption/password-kdf.ts`, one per CPU up to 4, 429 past 32 waiting, #863);
  - `passkey`: HKDF of the passkey's PRF output (one per passkey, deleted with it);
  - `recovery`: HKDF of the recovery key (160 random bits, 8 groups of 4 Crockford base32, shown once).
- **Session**: a sign-in that opens the key gives the session a random secret in the `data_key` cookie (`__Host-` in production, httpOnly, lives as long as the session can) and stores the key wrapped by it on the refresh token row (`refresh_tokens.session_key`, `<salt>.uk:v1:…`), copied at each rotation. The database drops it when the token is revoked (`refresh_tokens_drop_session_key`), and refuses it in clear.
- **Second step** (#566): the password opens the key at the first step; it waits wrapped (purpose `challenge`) in the step's signed token, its secret in the `data_key` cookie, and the accepted code hands it to the new session. Neither the token nor the cookie opens it alone.
- **A passkey sign-in from a session that holds the key** (the fresh sign-in of « Ouvrir » the vault, #789) hands that session's key on to the new one (same user, its refresh token and `data_key` cookie both), and a PRF output with no wrapper yet adds the passkey's wrapper (`openForPasskeySignIn`).
- A session that could not open the key (a passkey without PRF, the previews' demo sign-in) is **locked**: Réglages › Sécurité › Clé de secours unlocks it with the password (`POST /api/auth/keys/unlock`).
- **Password change** wraps the key again for the new password. **Forgotten password**: with the recovery key the key is kept; without it the reset is refused with `Recovery key needed` until the page has said the encrypted text will be lost (`loseEncryptedText`), then the user's keys are made anew.
- **Access tokens** never reach `/api/auth/keys`; each token keeps its own copy of the key ([below](#tokens-and-the-remote-mcp-b4-748)).
- Never logged: a key, a secret, a password or a recovery key. Specs: `auth/keys/user-keys.http.spec.ts` (no clear key in a dump or the logs; password, PRF and recovery key open the same key; resets).

## Labels, notes and names under the key (B2, #746)

- **Columns**: `transactions.raw_label`, `merchant`, `note`; the notes of `receivables` (and `forgiven_note`), `receivable_payments`, `crypto_holdings`, `balance_snapshots`, `envelope_movements`, `budgets`, `month_closes`, `recurring_items`; `contacts.name` and `match_labels`; `envelopes.name`; `crypto_wallet_keys.public_key`. Declared with `userText()` / `userTextList()` (`database/schema/encrypted.ts`, listed in `USER_TEXT_COLUMNS`); `shared_claims.dispute_note` stays on the server's key until shared objects (B6, #750).
- **Values**: `ut:v1:<iv>:<ciphertext + tag>`, AES-256-GCM under a key derived from the data key (HKDF, `capi user text v1`), bound to the user and the column (`common/encryption/user-text.ts`). Before a user moves, a column holds what it held: clear labels and names, `enc:v1:` notes, words and wallet keys (#569).
- **Request**: `OwnerScopeInterceptor` opens the session's copy of the data key (one query, `database/text-sweep.ts`) and runs the request with it; Drizzle encrypts and decrypts on the way. Never compare, sort, group or `coalesce` these columns in SQL: read them, then work in the API (`transactions/shown-label.ts` for « merchant, else bank label », `owed/contact-names.ts` for a contact's name, found by its keyed hash `name_index`).
- **Moving a user**: the first request whose session holds the key re-encrypts every value of the user (one savepoint, an advisory lock, a row changed meanwhile is left to the next request), then sets `user_keys.text_encrypted_at`. From then on the trigger `refuse_clear_user_text` refuses anything but `ut:v1:` in those columns, whoever writes. A reset without the recovery key makes a new key: the old values read « Illisible ».
- **Without the key** (a locked session, a token without a copy): reading shows « Verrouillé » (a wallet key answers 423), writing answers 423. A job never reads them ([below](#jobs-b5-749)); a notification goes without the contact's name.
- **The switch** `USER_TEXT_ENCRYPTION`: unset, it is on everywhere but production and the specs (staging and previews are on, through `DEMO_STAGING_DATABASE`); `true` / `false` decide. Production can turn it on: search came with #747, tokens with #748 (a token made before needs to be made again) and jobs with #749 ([below](#jobs-b5-749)).
- **Not yet under the key** (follow-up issue): recurring items' names, rule patterns, a closed month's report, an import's preview, the manual rows an import absorbed, the copies in shared tables.
- Specs: `common/encryption/user-text.spec.ts`, `database/text-sweep.http.spec.ts` (a dump shows no label, note or name; the screens show the same text; clear text refused once moved; a locked session).

## Search, rules and dedupe (B3, #747)

- **Search** (`GET /api/transactions?q=`, the summary, the MCP's `search_transactions`): the other filters narrow the rows in SQL, then each label and merchant is decrypted and searched in the API (`TransactionsService.searchLabels`, case ignored, `%` and `_` plain characters, as `ILIKE` did). The same path whether the user is moved or not. A session of a moved user without the key answers 423 rather than finding nothing.
- **Rules and probable duplicates** already ran in the API on the decrypted rows, at import and on « Appliquer les règles »: unchanged.
- **Dedupe hash** (`imports/dedupe/dedupe.ts`): once a user is moved, a bank row's hash is `k:` + HMAC-SHA256 under a key derived from the data key (`dedupeKeyOf`, `dedupe:v2`, 62 hex), same fields and occurrence index as `dedupe:v1`: a re-import or an overlapping file still finds every row, identical ones included, and a dump no longer lets anyone test a guess of a label. The sweep that moves a user makes their stored hashes again under the key, each keeping its occurrence (`rekeyDedupeHashes`). Database: `transactions_keyed_hash_form` (a `k:` hash is 62 hex) and the trigger `refuse_unkeyed_dedupe_hash` (a moved user's bank row takes a keyed hash only). A preview made before the move is refused at commit (409, upload again).
- **Migration 0091** set `text_encrypted_at` back to null for the users already moved (staging, previews): their next request with the key moves them again, which now also makes their hashes again.
- **Limit**: after a reset without the recovery key the old hashes stay under the old key, so a file re-imported over days imported before the reset is not recognised exactly (its rows are compared as probable duplicates only).
- Specs: `imports/encrypted-labels.http.spec.ts` (re-import, overlap, rules, search, totals, a dump, the refusals), `imports/dedupe/dedupe.spec.ts` › keyed hashes.

## Tokens and the remote MCP (B4, #748)

- **Copy per token**: a personal access token, an OAuth authorization code and each OAuth access or refresh token of the remote MCP keep the data key wrapped by **the token itself** (`data_key`, `<salt>.uk:v1:…`, HKDF of the token, purpose `token`, `wrapForToken` / `openForToken` in `common/encryption/user-keys.ts`). The row keeps only the token's SHA-256, so neither the row nor a dump opens it.
- **Made from the session**: creating a token (`POST /api/access-tokens`) or approving a connection (`POST /api/oauth/authorize`) copies the session's key (`UserKeysService.dataKeyForNewToken`); a user who has a key but whose session is locked gets 423 (« Vos données sont verrouillées sur cet appareil… »), so no token is made blind. A user with no key yet (an admin) gets a token without a copy.
- **Handed along**: the code's copy goes to the first access and refresh token at the exchange; each refresh opens the spent refresh token's copy and wraps it for the next pair. The code and the spent refresh token are read `FOR UPDATE` before they are used.
- **Request**: `JwtGuard` puts the token's wrapped copy on `request.accessToken.wrappedKey`; `loadTextKeys` opens it with the presented bearer, so a token reads and writes labels and notes like the session (and moves the user's text if it is the first to hold the key).
- **Destroyed**: the database drops the copy when a token is revoked or rotated (`personal_access_tokens_drop_data_key`, `oauth_tokens_drop_data_key`) or a code is used (`oauth_authorization_codes_drop_data_key`), and refuses one that is not wrapped (`*_data_key_wrapped`). A reset without the recovery key drops every token's copy (`dropTokenCopies`).
- **Older tokens**: a token or connection made before #748 has no copy: it reads « Verrouillé » and its writes answer 423 once the user moved; the MCP says to make a new token or reconnect.
- Specs: `auth/keys/token-data-key.http.spec.ts` (reads and writes with a token, revoke, rotation, locked session, database rules), `common/encryption/user-keys.spec.ts`.

## Jobs (B5, #749)

- **A job holds the public key only**: `DatabaseService.asOwner` outside a request of that user (the nightly jobs, a notice to another user) runs with `jobTextKeys` (`database/job-keys.ts`): `job: true`, the user's X25519 public key. Reading a `ut:v1:` or `us:v1:` value is refused (`TextLockedError`), even what the job wrote. Code that needs a label in a job finds another way (below) or skips.
- **Writing for a moved user**: a job's label is **sealed** to the public key (`us:v1:<ephemeral>:<iv>:<body>`, X25519 + HKDF + AES-256-GCM, bound to the user and the column, `common/encryption/sealed-text.ts`): only a transaction's `raw_label` and `merchant` (`SEALABLE_COLUMNS`); any other column answers 423. A user not moved yet gets what they got before (clear label).
- **Database**: `refuse_clear_user_text` accepts `us:v1:` for a moved user in `transactions.raw_label` and `merchant` only, and sets `user_keys.sealed_text_at` (to the millisecond). `transactions_merchant_length` lets a sealed merchant through.
- **Next request with the key**: the session opens the private key (wrapped by the data key) and reads a sealed value directly; `OwnerScopeInterceptor` then makes every `us:v1:` value of the user `ut:v1:` (`resealUserText`, same lock and savepoint as the sweep) and clears `sealed_text_at` unless a job sealed again meanwhile. After a reset without the recovery key a sealed value reads « Illisible ».
- **Expected charges** (#661): for a moved user the job does not group the series again (it reads no label): the item's stats from the last detection stand (next date, amount, name, category), and the charge's label and merchant are sealed.
- **Crypto daily close** reads no text: it closes a moved user's days as before.
- **Wallet sync while away**: per key, the owner chooses « Synchro hors connexion » (`syncWhileAway`, `PATCH /api/accounts/:id/wallet-keys/:keyId`). On, a copy of the key under the server's key (#569, `crypto_wallet_keys.sync_key`, `enc:v1:` only, checked) lets the nightly crypto close sync the wallet first (`WalletSyncService.syncAway`, only accounts whose every key has the copy); off (the default), the copy is deleted and the wallet syncs only while the owner is signed in (the page's live step).
- **Notifications** are unchanged: their text never carries a label (#721).
- Specs: `database/job-text.http.spec.ts` (sealed labels, read and moved at the next request, no job reads a label, a note or what it sealed, the database refusals), `crypto/wallet-sync/wallet-sync.service.spec.ts` › while away, `crypto/daily-close/crypto-daily-close.service.spec.ts` › moved owner.

## Screens

- **Clé de secours** sheet (`components/data-key/RecoveryKeySheet.tsx`): Créer → Ranger (copy, or a `.txt` file) → Vérifier (typed back). Shown after sign-in until the key is typed back; « Plus tard » lasts until the tab is closed (`RecoveryKeyPrompt`).
- **Wallet key screen** (`WalletKeySheet`): « Synchro hors connexion » switch (#749).
- **Réglages › Sécurité** (`components/security/SecurityPage.tsx`): the top card says « Données fermées ici » with « Ouvrir » (password, `UnlockForm`) when this session could not open the key, « Clé de secours à ranger » while it is not typed back, else « Tout est en ordre »; the « Clé de secours » row's sheet shows kept or not and makes a new key; the « Face ID » sheet has « Ouvre mes données » → « Activer » for passkeys without a PRF wrapper (`DataKeyPasskeys`, `POST /api/auth/keys/passkey`).
- **Nouveau mot de passe**: asks for the recovery key when the account has a data key; « Je ne l'ai pas » says what is lost first.

## PRF

Every passkey ceremony asks for `prf.eval.first` = `PRF_INPUT` (the same for all: a discoverable sign-in does not know which passkey answers). The browser's output is sent apart as `prf` (base64url). Safari 18+ with iCloud Keychain and Chrome with Google Password Manager give one; Windows Hello and older browsers do not, and those sessions stay locked until unlocked by password.
