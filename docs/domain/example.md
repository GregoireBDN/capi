# « Voir un exemple » (#1538)

The welcome's first screen offers « Voir un exemple » to someone with no statement at hand: since 2027-01-01 a [guided demo](guided-demo.md) (#1913), whose last screen opens what is described here with « Me promener dans l'exemple »: Capi full of example figures, then « Mettre mes chiffres ». The owner's choice (2026-12-27): the example lives **apart**, a demonstration that can only be read, never rows in the user's own account. Its look is his « Cadre bleu » (2026-12-30, over a pill above the tab bar and a tour of four screens).

## In short

- **One example account per server** (`users.role = 'example'`), filled with the demo data's synthetic figures (`generateDemoData`, `EXAMPLE_USER`, #219). **Nobody signs in to it**, and it is nobody's: no private row of a real user is read, and none is written.
- A signed-in user reads it through the **example pass**, a cookie the API sets and clears. While it is held, every read is answered from the example account and **everything else is refused** (403 `The example is read only`).
- **No example row is ever in the user's account**, before or after: entering and leaving write nothing under the user.
- Three versions, aligned: the web on a phone, on a computer, and the Expo app.

## The example account

- Made at the first `POST /api/example/enter` of a server (`ExampleService.ensure`, in a transaction of its own under an advisory lock), and **made again once it is 7 days old** (`EXAMPLE_MAX_AGE_DAYS`), so its months stay recent. Never in the seed: a server nobody looks at the example on has none.
- The demo data of « Lou », without what makes an account someone's: no password, no key, no tester's counts, no feedback, no taught word. With no data key its labels are in clear, never « Verrouillé ».
- **Without the kinds of account still being tried** (PEA, Compte-titres, Crypto) while they are closed to it ([modules](modules.md#modules-still-being-tried)): an example that holds one is made again.
- **Its modules « Documents » and « Assistant » are off**: what they show is the user's own (their files, their connections), so their pages and rows are hidden there, the usual way ([modules](modules.md)).
- `role = 'example'` is not `'user'`: the jobs that go through every user (`each-owner.ts`), the seed, the daily closes and the testers' counts leave it out; the admin's list of users does not show it and cannot act on it.

### Database rules (migration `0145_example_account`)

| Rule                                                                                                           | How                                              |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| One example account at most                                                                                    | trigger `users_example_account`                  |
| Never an account that was someone's, and never becomes one (the role is set at the insert and does not change) | same                                             |
| No password, never suspended, no tester's dates, status `active`                                               | same                                             |
| Never a server's first account                                                                                 | same                                             |
| No session, passkey, access token, OAuth grant, second step, sign-in code or linked identity                   | `user_must_be_active()`, on each of those tables |

Specs: `example/example.constraints.spec.ts` breaks each one and expects the refusal. The migration changes no existing row.

## The example pass

- `POST /api/example/enter` (a session is needed): makes sure the account is there, then sets the cookie `example` (`__Host-example` in production; httpOnly, 2 hours), a token signed with a key derived from `JWT_SECRET`, which names nobody. `POST /api/example/leave` (public) clears it; so do a sign-in and a sign-out. Cookies go through `auth/session-cookies.ts` only.
- `JwtGuard` reads it before the session's cookie (never with a `Bearer` token): a request that holds a valid pass is answered **as the example account**, and only where a read-only access token would be (`GET` / `HEAD` routes not marked `@TokenAccess('none')`). Any other route answers 403. With no example account on the server, the pass is ignored and the session answers as usual.
- `GET /api/auth/me` then returns the example account (`role: 'example'`): this is how the web and the app know to draw the frame. The request's limits stay those of the real session (`session-user.throttler.ts`).
- The request log and the security signals are unchanged; nothing of the visit is kept about the user.

Specs: `example/example.http.spec.ts` (reads answered from the example, writes and session-only routes refused, a forged or expired pass or a session token is no pass, entering needs a session and writes nothing under the user).

## What is shown (« Cadre bleu »)

- **Entry**: « Me promener dans l'exemple », the last key of the [guided demo](guided-demo.md). It opens the dashboard of the example; everything is read again whole, so nothing read as the user stays on the screen (the web loads the page again; the app resets its queries).
- **Frame, on every page**: a band in the welcome's blue across the top, « Exemple » with the eye on the left, the white key « Mettre mes chiffres » on the right, and a blue edge around the app, whose panel has rounded corners. On a computer the band is above the header and the sidebar.
- **Exit**: « Mettre mes chiffres » clears the pass and comes back to the welcome's three ways. Past its 2 hours, the next page is the user's own again.
- **Nothing can be changed**: a save that fails says « C’est un exemple » (one bubble, `tone: info`), the tab bar has no « + », and what is the user's own is not there: Réglages (the row on top of the Menu, the sidebar's foot, the account menu on a computer; `/settings…`, `/bienvenue` and `/demo` lead to the dashboard), Documents and Assistant (modules off). The prompts of the real account (install, recovery key, offline leftovers, notifications, a tester's counts) wait.
- A few reads that only a session may do (the account's photo, the banks linked, the data key's state) are not asked while looking: the screens get « none ».

| Version | Where                                                                                                                                                            |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web     | `lib/example.ts`, `components/example/ExampleFrame.tsx` (`ExampleBand`, `ExampleEdge`, drawn over the shell: no page is laid out differently), `routes/_app.tsx` |
| App     | `lib/example.ts`, `lib/example-visit.ts`, `nav/ExampleFrame.tsx` (around the screens, in `app/_layout.tsx`), `demo/DemoEnd.tsx`                                  |

## Not proven

Seen in a browser only (web at 320, 390 and 1280, the app's browser build at 390): on a real iPhone, the frame's foot beside the screen's own corners, the half panels over it, and the pass kept in the phone's cookie jar are unproven.
