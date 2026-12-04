# Invitations and sign-up (#546)

Sign-up stays closed after the first account (the admin, ADR 0009); everyone else comes in by an invitation.
Rules shared with every auth route: [`auth-and-sessions.md`](auth-and-sessions.md).

**Invitations** (`apps/api/src/auth/invitations/`, migration `0062`): the admin invites from Réglages › Amis (`FriendsSettings`, admin only, until the users page of #560).
`POST /api/invitations` (name, email; session only, admin only: `AdminGuard` answers 404 to anyone else) creates the user with `users.status = 'invited'` (no password, no passkey) and an `invitations` row: the SHA-256 of a 32-byte code (`code_hash`, unique), who invited, `expires_at` (7 days, `INVITATION_TTL_MS`), `used_at`, `revoked_at`.
The link `<APP_URL>/inscription#code=…` is **emailed to the invited person only** (`InvitationEmail`, no tracking, no redirect) and **never returned to the admin**, who can't open a friend's sign-up page (owner's rule, 2026-11-30): the answer says only whether the email left (`emailed`); without SMTP (staging, previews) or when sending fails, the invitation waits and « Renvoyer » sends it later. The code travels **in the fragment**, which no browser sends to a server, so no API, web or Caddy log can hold it, and the page removes it from the address bar.
`GET /api/invitations` lists the pending ones (never a code), `POST /api/invitations/:id/resend` revokes the old code and emails a new one, `DELETE /api/invitations/:id` deletes the invited user (and the invitation with it).
The sign-up side is public and throttled like `register` (`invitation`, 5/min/IP), the code always in a POST body: `POST /api/auth/invitation` (what the page shows: email, name, who invites), `.../passkey-options` (creation options for the invited user), `.../accept` (name, and a password, a passkey or both; spends the code by one conditional `UPDATE ... RETURNING` in the same transaction as the account's activation, its first categories and its passkey, then signs in with `sign_up`).
Wrong, used, expired or revoked codes all get the same 400 (`Invalid or expired invitation`); the logs keep the reason only.
**In the database**: an invited user has no password (`users_invited_without_password`), gets no session, passkey or access token (`user_must_be_active` triggers), and never goes back from `active` (`users_stay_active`); an invitation is used or revoked, never both, stays so (`invitations_stay_spent`), and a user has at most one live one (`invitations_one_live_per_user`).
The forgotten-password flow ignores invited users and lets a passkey-only account (an invitation finished with Face ID) set its first password.
**The page** (`/inscription`, `InvitationSignUp`, the owner's « B · Face ID d'abord »): the `AuthFrame` card with who invites and the locked email, « Créer avec Face ID » first, « Avec un mot de passe » opening name and password in the same card; without a valid code, « Sur invitation ».
After it, `/bienvenue` offers a first account or a first import.
**Demo**: `pnpm db:demo` adds a pending invitation from the demo owner (`DEMO_INVITATION`, `invitetest@finances.test`, code `demo-invitation`, 30 days), so a preview, which sends no email, can open `/inscription#code=demo-invitation`.
`invitations` is an identity table (outside row-level security, ADR 0009).
