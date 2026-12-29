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

## Sending from the web (#1686)

A round key beside the magnifier and the eye (the owner's choice, 2026-12-29), `FeedbackKey`, drawn for a tester only, opens « Un retour »: the page as a picture, the kind, a few words, « Envoyer ». It speaks of a page only: a half panel covers the header.

- **The picture is drawn from a covered copy** (`lib/page-picture.ts`, `modern-screenshot`, loaded when the key is used): the shell's copy is covered, drawn as an SVG in a canvas, then sent as one flat JPEG. The page itself never changes and nothing goes to another service. What is covered is not in the picture any more.
- **What is covered** is decided in `@capi/shared/covered-text`, refused by default: every figure but a date, a time, a percentage or a count (« 3 jours »), amounts spelled out, initials, and every text that repeats a text of the API's answers held by the page (`namesIn`); categories and page names stay. Fields are emptied; shop, bank and face pictures become a grey disc. The bars' lengths and percentages stay readable.
- « Cacher une partie » covers more by finger, painted into the picture.
- **No Content-Security-Policy change**: the library's own frame is replaced (`plainFrame`), its HTML being refused by Trusted Types (#846). A change of the library's version is tried again on a production build.
- When the browser can't draw the page (« Sans image »), the words go alone.
- Not there on the screens without the header: the welcome (`/bienvenue`), « Documents » just added on a phone, sign-in.

## Three versions

Sending: web on a phone and on a computer #1686, Expo app #1687. Reading: the admin site only (#1688).
