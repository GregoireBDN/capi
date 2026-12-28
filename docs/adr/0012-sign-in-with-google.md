# ADR 0012 — Signing in with Google (and other OpenID Connect providers)

- **Status**: Accepted (2026-12-09, the owner's choice on the decision card of #896)
- **Date**: 2026-12-09
- **Issue**: #896 (Google), then #897 (Apple and others), #898 (Google Drive files)

## Context

The owner wants « Se connecter avec Google, Apple et tutti quanti », as on most apps. Today a sign-in is a password and a second step (#566), or Face ID (a passkey); sign-up is by invitation only (ADR 0009, 0010); and every sign-in also opens the user's **data key** (ADR 0011 B1, #745), which the server never keeps in clear: the password, a passkey's PRF output or the recovery key wraps it.

An OpenID Connect sign-in brings no secret Capi could use: Google says « this is account 1234 », nothing more. It cannot open the data key.

## Decision

1. **Google signs in, then Face ID or the password opens the data.** Back from Google the browser holds a 5-minute signed step (`oidc_step` cookie), not a session. « Ouvrir mes données » offers Face ID (an ordinary passkey sign-in) or the password (`POST /api/auth/oidc/password`), which opens the data key and the session (`sign_in_method` `google`). Rejected: a wrapper of the data key kept by the server for Google (the operator could open the data, against ADR 0011); Google only for accounts without encrypted text (useless once text is under the key).
2. **Google stands for the second step.** With the password after Google, no code is asked: Google (with its own two steps) proves possession, the password knowledge. The password still goes through the account's lockout (#565) and the proof of work (#567).
3. **Only accounts linked beforehand.** A Google account signs in only to a Capi account that linked it in Réglages › Sécurité (fresh session), matched by the ID token's `sub`, **never by the email**. An unlinked one gets « Ce compte Google n'est lié à aucun compte Capi », the same whatever the email. No sign-up through Google (ADR 0010).
4. **Never the admin account** (#568): the service and the database (`user_identities_not_for_admins`) refuse it.
5. **What is kept**: `user_identities` (provider, a keyed hash of `<provider>:<sub>` under a key derived from `JWT_SECRET`, linked and last used dates). No email, name, picture or token: the scope is `openid` alone. One exception, the owner's choice of 2026-12-28 (#1580, « Seulement sur demande », over « at every Google sign-in » and « never »): « Photo Google » in Réglages › Compte makes one trip of its own with `openid profile`, where the API reads the ID token's `picture` only, fetches it from Google's picture host and hands the image to the device, which cuts and saves it as the account's photo. Nothing else of that trip is kept or logged: no name, no address of the picture, no token, and it neither signs in nor links.
6. **How**: authorization code + PKCE (S256) + `state` + `nonce`, all server-side; no Google script in the page (CSP and Trusted Types, #846, unchanged). The ID token is checked against Google's keys (RS256, issuer, audience, expiry, `nonce`; `email_verified` only when the token names an email, which scope `openid` never does, #897). `state` and the step are spent once. Off unless `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set (staging, previews and local runs have none).
7. **Generic**: a provider is an entry of `auth/oidc/providers.ts`; Apple (#897) adds one.

## Consequences

- On a phone that has Face ID, Google adds nothing: Face ID alone already signs in. Google helps on a device without a passkey, where it replaces the email + code.
- Google learns that the user signs in to Capi (privacy policy, `docs/gdpr/processors.md`).
- Rotating `JWT_SECRET` unlinks every Google account (the keyed hashes no longer match): each user links again.
- An invitation cannot be finished with Google yet (#546 asks for Face ID or a password, which opens the data key anyway).
- Previews have no Google client: the owner tests on production.
