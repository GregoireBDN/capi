# Per-user data key (ADR 0011 B1, #745)

Each user gets a **data key** that the server never stores in clear: the first step of [ADR 0011](../adr/0011-hiding-data-from-the-operator.md) option B. B1 makes and keeps the key; the document vault (#789, [documents](documents.md)) is the first to use it, and B2 (#746) encrypts labels, notes and names.

## In short

- **Data key**: 32 random bytes per user, made at their first sign-in that can keep it: a password, or a passkey that gives a WebAuthn PRF output. An admin account has none (#704, `user_keys_not_for_admins`).
- **Key pair**: X25519 per user, the public key in clear in `user_keys` (jobs B5, sharing B6), the private key wrapped by the data key.
- **Wrappers** (`user_key_wrappers`): the data key wrapped (AES-256-GCM, `uk:v1:`) once per way in, each bound to its user and purpose:
  - `password`: Argon2id (19 MiB, 2 passes, `@noble/hashes`, ~0.35 s), params stored with the wrapper;
  - `passkey`: HKDF of the passkey's PRF output (one per passkey, deleted with it);
  - `recovery`: HKDF of the recovery key (160 random bits, 8 groups of 4 Crockford base32, shown once).
- **Session**: a sign-in that opens the key gives the session a random secret in the `data_key` cookie (`__Host-` in production, httpOnly, lives as long as the session can) and stores the key wrapped by it on the refresh token row (`refresh_tokens.session_key`, `<salt>.uk:v1:…`), copied at each rotation. The database drops it when the token is revoked (`refresh_tokens_drop_session_key`), and refuses it in clear.
- **Second step** (#566): the password opens the key at the first step; it waits wrapped (purpose `challenge`) in the step's signed token, its secret in the `data_key` cookie, and the accepted code hands it to the new session. Neither the token nor the cookie opens it alone.
- A session that could not open the key (a passkey without PRF, the previews' demo sign-in) is **locked**: Réglages › Sécurité › Clé de secours unlocks it with the password (`POST /api/auth/keys/unlock`).
- **Password change** wraps the key again for the new password. **Forgotten password**: with the recovery key the key is kept; without it the reset is refused with `Recovery key needed` until the page has said the encrypted text will be lost (`loseEncryptedText`), then the user's keys are made anew.
- **Access tokens** never reach `/api/auth/keys` (#748 gives them their own copy).
- Never logged: a key, a secret, a password or a recovery key. Specs: `auth/keys/user-keys.http.spec.ts` (no clear key in a dump or the logs; password, PRF and recovery key open the same key; resets).

## Screens

- **Clé de secours** sheet (`components/data-key/RecoveryKeySheet.tsx`): Créer → Ranger (copy, or a `.txt` file) → Vérifier (typed back). Shown after sign-in until the key is typed back; « Plus tard » lasts until the tab is closed (`RecoveryKeyPrompt`).
- **Réglages › Sécurité › Clé de secours** (`DataKeyCard`): kept or not, a new key, unlock a locked session, « Face ID ouvre vos données » for passkeys without a PRF wrapper (`POST /api/auth/keys/passkey`).
- **Nouveau mot de passe**: asks for the recovery key when the account has a data key; « Je ne l'ai pas » says what is lost first.

## PRF

Every passkey ceremony asks for `prf.eval.first` = `PRF_INPUT` (the same for all: a discoverable sign-in does not know which passkey answers). The browser's output is sent apart as `prf` (base64url). Safari 18+ with iCloud Keychain and Chrome with Google Password Manager give one; Windows Hello and older browsers do not, and those sessions stay locked until unlocked by password.
