# Data protection impact assessment (Art. 35)

Written 2026-12-04 for #571, following the CNIL method (context, principles, risks, measures) in short. To review before go-live (#579), whenever a new kind of data or an outside service is added, and at the latest every year.

## Is it required?

The CNIL [list of processing that needs a DPIA](https://www.cnil.fr/fr/liste-traitements-aipd-requise) does not name personal finance tools; the EDPB criteria (WP248) ask for a DPIA when two of nine are met. Capi meets one: **highly personal data** (financial data). It does not meet: large scale (at most 20 accounts, ADR 0010), systematic monitoring, evaluation or scoring, automated decisions with legal effect, matching of datasets from different controllers, vulnerable people, innovative technology, preventing the use of a right or a contract. So it is **not required**; it is done anyway because the data is a user's whole financial life, and kept short.

## Context

A free, invitation-only web app run by a private person. Users import their own bank statements. One account, the controller's own, may also be read through a bank connection (#1312, ADR 0014): off until a provider's key is set, closed to every other user. Data: see [`register.md`](register.md). Hosting: one EU VPS, encrypted off-site backups; emails through Resend ([`processors.md`](processors.md)). Public on `capi.<domain>` only, admin on the tailnet (ADR 0010).

## Principles

- **Purpose and minimisation**: only what the features need; no IBAN, no bank credentials (a connection's user signs in on the bank's page), no identity document, no phone number. Import files are parsed, not stored. Notifications carry no amount or label (checked by the database, #721; only the email between two linked friends shows their shared expenses' amounts), which matters most for the installed app's, whose text Apple can read (#1501).
- **Legal bases**: contract for the service, consent for push, legitimate interest for security and invitations ([`register.md`](register.md)).
- **Retention**: per entry in the register; backups 12 months after deletion (#551 may shorten it).
- **Information and rights**: `/confidentialite` before sign-up; access, portability, rectification and erasure are self-service ([`rights.md`](rights.md)).
- **Processors**: DPAs and transfer bases in [`processors.md`](processors.md).

## Risks

| Risk                                                  | What would happen to a user                                                                | Main sources                                                                                                                                                      | Likelihood before measures                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Illegitimate access** (someone reads a user's data) | Their spending, income, debts and habits exposed; embarrassment, fraud targeting, pressure | Account takeover (phishing, reused password), a bug letting one user read another's rows, a stolen disk or backup, an unlocked phone in other hands, the operator | Significant (financial data is valuable; the service is reachable from the internet) |
| **Unwanted change** (data altered)                    | Wrong balances and forecasts, bad decisions                                                | Takeover, a stolen access token, a bug                                                                                                                            | Limited                                                                              |
| **Disappearance** (data lost)                         | Hours of re-import; history lost                                                           | Server loss, ransomware, a bad migration                                                                                                                          | Limited (the user keeps their bank statements)                                       |

## Measures

- **Isolation between users**: row-level security forced on every private table, a request scope per user, path ids checked before the handler (ADR 0009, `app.isolation.spec.ts`); multi-user audit #553 without high findings.
- **Account security**: passkeys, long passwords checked against a breached list (#567), per-account lockout (#565), a second step after the password for every account (#566: a code by email, an authenticator app or Face ID), sessions revocable from Réglages, short access tokens.
- **Transport and edge**: TLS only, HSTS, strict CSP, no CDN or proxy reading the data (ADR 0010), the admin off the public internet.
- **At rest**: server-side encryption of the most sensitive columns (#569), encrypted backups at another EU provider; operator access logged and shown to users (ADR 0011 A, #743); free text encrypted with each user's key before go-live (ADR 0011 B, #744).
- **Bank connections** (#1312): read only, a consent the user gives at their bank, of limited length, ended from Capi or the bank; its references encrypted, never shown, exported or logged; no payment can be made with them.
- **Logs**: never a label, an amount or a query string (#181), failed queries without their values.
- **Testers' counters** (#1523, register entry 7): the admin sees a tester's first name with their step, days, time and blockages. It is a small, known group, so the measure is limited to them, to closed lists the database checks (no amount, label or text can be written), to a day (no time of day), to 3 months; the pages and gestures carry no name at all. Told before sign-up, refused with one switch that deletes it. No scoring, no decision about anyone.
- **Testers' feedback** (#1685, register entry 8): a picture of a page could show finances to the admin. Amounts and names of expenses are hidden, the tester sees the picture and covers more before sending, and can send words alone. Encrypted at rest, read through the admin routes (session, no access token) and, only while the admin leaves it on, by the controller's Claude without a first name nor the picture (#1701); gone 90 days after being settled.
- **Emails between linked friends** (#1844): a shared expense's title, day and amount go through the email processor in the United States, as the one asked may not be signed in. Limited to what the two already share, never a balance or a bank label; not in the subject; stopped by « Ne plus recevoir » or in Réglages › Notifications; the processor keeps it 30 days.
- **Exposure**: no outside analytics, no third-party script, no tracking pixel in emails.
- **Detection and response**: monitoring and alerts (#570), the breach procedure ([`breach.md`](breach.md)), pentest before go-live (#572–#578).

## Residual risks, accepted

- The operator can still read amounts and dates, and could change the code to capture the next sign-in (said plainly in ADR 0011 and in the policy).
- No protection against a large DDoS (ADR 0010): low availability need, acceptable.
- A takeover of the user's own email box allows a password reset; passkeys and the authenticator app limit it (the emailed code does not: it goes to the same box).

With the measures above, the residual likelihood of illegitimate access is judged **limited**, severity **significant**: acceptable for a free service among invited friends. No prior consultation of the CNIL is needed (Art. 36 applies only to a high residual risk).
