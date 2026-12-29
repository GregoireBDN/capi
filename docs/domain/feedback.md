# What testers send (#1685)

A tester shows a page and says a few words; the admin reads, sorts and settles them (epic #1680). The owner's ask (2026-12-29): only the testers he picks, a quick picture and something written, kept where he can deal with it.

## In short

- **Only a tester** (`users.tester_since`) sends one: `POST /api/feedback` answers 404 to anyone else, and the database refuses the row (`tester_feedback_testers_only`). Someone taken off the testers sends no more; what they sent stays until it is settled.
- **Only the admin reads them**: `/api/admin/feedback` (session and `AdminGuard`, never an access token). `tester_feedback` is a private table of the sender with a second policy, `tester_feedback_admin`; it is the only one.
- **The words and the picture are encrypted with the server's keys** (`encryptedText`), not the tester's own: the admin has to read them. Never logged, never in a notification, never copied to the repository or an issue (a picture may name shops).
- **At least words or a picture**. The kinds, the states and the limits are in `@capi/shared/feedback`; the pages and platforms are the counters' (`@capi/shared/usage`). A name added to a list needs a migration of the checks (`feedback.constraints.spec.ts` fails otherwise).

## What is kept

| Field                   | Holds                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `kind`                  | `bug` « Ça bugue », `lost` « Pas clair », `idea` « Une idée »                      |
| `text`                  | Up to 1000 characters, encrypted                                                   |
| `picture`               | One JPEG up to 400 KiB, metadata dropped (`common/photo/jpeg.rules.ts`), encrypted |
| `screen`, `platform`    | The page's name, never its address; app, web on a phone or on a computer           |
| `app_version`, `device` | Capi's version; the phone's model, or the browser and its size                     |
| `state`, `settled_at`   | `new`, `todo`, `done`; the instant it was settled, only while `done`               |

- `FeedbackRetentionJob` deletes, every night, what was settled 90 days ago or more. The account's deletion takes them all. « Télécharger mes données » holds them (`tables/tester_feedback.csv`).
- The API can't tell whether a picture hides the amounts: the web and the phone app do it before sending (#1686, #1687).

## Three versions

Sending: web on a phone and on a computer #1686, Expo app #1687. Reading: the admin site only (#1688).
