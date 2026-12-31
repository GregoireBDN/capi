# What testers send (#1685)

A tester shows a page and says a few words; the admin reads, sorts and settles them (epic #1680). The owner's ask (2026-12-29): only the testers he picks, a quick picture and something written, kept where he can deal with it.

## In short

- **Only a tester** (`users.tester_since`) sends one: `POST /api/feedback` answers 404 to anyone else, and the database refuses the row (`tester_feedback_testers_only`). Someone taken off the testers sends no more; what they sent stays until it is settled.
- **Only the admin reads them**: `/api/admin/feedback` (session and `AdminGuard`, never an access token), and the owner's Claude once he opens it, [without names nor pictures](#read-by-the-owners-claude-1701). `tester_feedback` is a private table of the sender with a second policy, `tester_feedback_admin`; it is the only one.
- **The words and the picture are encrypted with the server's keys** (`encryptedText`), not the tester's own: the admin has to read them. Never logged, never in a notification, never copied to the repository or an issue (a picture may name shops).
- **At least words or a picture**. The kinds, the states and the limits are in `@capi/shared/feedback`; the pages and platforms are the counters' (`@capi/shared/usage`). A name added to a list needs a migration of the checks (`feedback.constraints.spec.ts` fails otherwise).

## What is kept

| Field                   | Holds                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| `kind`                  | `bug` « Ça bugue », `lost` « Pas clair », `idea` « Une idée », `answer` « Ça répond à côté » |
| `text`                  | Up to 1000 characters, encrypted                                                             |
| `picture`               | One JPEG up to 400 KiB, metadata dropped (`common/photo/jpeg.rules.ts`), encrypted           |
| `screen`, `platform`    | The page's name, never its address; app, web on a phone or on a computer                     |
| `app_version`, `device` | Capi's version; the phone's model, or the browser and its size                               |
| `state`, `settled_at`   | `new`, `todo`, `done`; the instant it was settled, only while `done`                         |

- `FeedbackRetentionJob` deletes, every night, what was settled 90 days ago or more. The account's deletion takes them all. « Télécharger mes données » holds them (`tables/tester_feedback.csv`).
- The API can't tell whether a picture hides the amounts: the web and the phone app do it before sending (#1686, #1687).

## The tab, everywhere (#1845)

A drop of Capi's blue flowing out of the screen's right edge, over every page **and every open panel**, which stretches into « Un retour » when touched, or pulled. The owner's choice (« Goutte bleue », 2026-12-31): the key that was in the header left with the folded header and was out of reach in a panel, and « la possibilité de faire des retours » must always be there « sans que ça pollue l'interface ». Drawn for a tester only.

- **One drawing for the three versions**: `tabScene` (`@capi/shared/feedback-tab`) gives its outline, its icon and its words at each moment, with the spring, the places and the times. Asleep it stays in the page's margin, 20 px wide, and takes the finger on 24 × 72: at 44 wide it took the taps of the switches and keys beside it (`mobile-layout.spec.ts` found it, and lets this one be narrow).
- **Pulled, it follows the finger** (the owner, 2026-12-31: « j'aimerais bien que ça réagisse au slide »): the finger holds its tip up to its length, then it resists and thins (`pulledTo`). Let go past half its length, or thrown, it opens (`pullOpens`); else it goes back at the finger's speed. A mouse stretches it by coming over it, and clicks. On the web `touchstart` is refused on it: at the edge, Safari would turn the page.
- **It opens « Un retour », a whole page**, the only one of its kind (the owner, 2026-12-31: a panel over a panel « fait bizarre »; every other panel is a half panel). The screen shrinks into the picture it will send, and that picture grows back into the screen when the page is left with ‹. A panel already open stays under it, with what was typed, and is on the picture. With reduced motion, the page is simply there.
- **A finger leaves it too** (the owner, 2026-12-31: « quitter, annuler directement au doigt »): pulled to the right, where it came from, or down, the picture grows back into the screen, its edge moving with the finger (`@capi/shared/feedback-leave`). Let go past a third of the way (120 px at most), or thrown, it leaves; else it goes back to its place, and so it does with words typed, before « Abandonner la saisie ? ». Never down while the page scrolls or the keyboard is out (that puts the keyboard away), nor on « Cacher une partie », where the finger covers. With reduced motion, or without a picture, the page fades under the finger. A mouse has ‹ and Escape.
- **Told before the account**, by the last screen of what a tester reads ([invitations](invitations.md), the owner's ask), and it stretches by itself once on each device, for those who signed up before.
- Web: `FeedbackTab` hangs on the body with `data-over-panels`, which `SheetContent` and `DialogContent` don't take for a tap outside (`fromOverPanels`, as for a toast), and `aria-live="off"`, which keeps it readable while a dialog hides the rest.
- Web page: `SheetContent side="page"` (`WHOLE_PAGE`, for this page alone); the browser moves the screen into the picture (`moveScreen`, view transitions; without them it opens at once). Under a finger (`use-leave-pull.ts`), a copy of the picture grows over the page (`lifted-picture.ts`), then stands for it in that same transition. A wide window has the picture on the left, the words on the right.
- App page: `app/retour.tsx`, a `transparentModal` that draws its own ground (`use-screen-picture.ts`): the screen is seen until its picture covers it. The finger drives the same picture (`use-leave-pull.ts`); down, only when the page is seen whole (`usePageFits`).
- App: `nav/FeedbackTab.tsx`, in a window of its own on an iPhone (`FullWindowOverlay`, as the bubbles), taken again when a page or a panel opens: a panel comes over what was already there. Never over the lock, on the picture, nor on `/retour`.

## Sending from the web (#1686)

« Un retour »: the page as a picture, the kind, a few words, « Envoyer ».

- **The page moves first, then its picture is drawn**, 6 ms at a time (`pacer`): drawn before, it froze the animation, 0.6 s on a computer and 2.7 s on one four times slower. The screen as it was stays in the picture's place until then, and is seen turning into the covered one.

- **The picture is drawn from a covered copy** (`lib/page-picture.ts`, `modern-screenshot`, loaded when the tab is used): the copy of the shell, or of the whole body when a panel is over it (`whatIsShown`), is covered, drawn as an SVG in a canvas, then sent as one flat JPEG. The page itself never changes and nothing goes to another service. What is covered is not in the picture any more.
- **What is covered** is decided in `@capi/shared/covered-text`, refused by default: every figure but a date, a time, a percentage or a count (« 3 jours »), amounts spelled out, initials, and every text that repeats a text of the API's answers held by the page (`namesIn`); categories and page names stay. Fields are emptied; shop, bank and face pictures become a grey disc. A code or a key shown once (« Code anti-oubli », recovery codes, an access key) is covered whole, its letters too: `data-secret` on the web, any `selectable` text in the app. The bars' lengths and percentages stay readable.
- « Cacher une partie » covers more by finger, painted into the picture.
- **No Content-Security-Policy change**: the library's own frame is replaced (`plainFrame`), its HTML being refused by Trusted Types (#846). A change of the library's version is tried again on a production build.
- When the browser can't draw the page (« Sans image »), the words go alone.
- Not there before the sign-in.

## Sending from the phone app (#1687)

The same tab, the same page (`/retour`), the same rules of what is covered.

- **The app covers itself for a moment** (`lib/covering.ts`), as soon as the tab is pulled enough to open (`getReady`; `standDown` when it goes back), then the tab leaves the screen and the phone takes the picture (`nav/page-picture.ts`, `react-native-view-shot`). While it lasts every `T`, and the `TextInput` and `Image` of `ui/covered.tsx`, draw themselves covered; a coin's logo, a brand's and a PDF do it themselves, and a conversation with the assistant names what no query holds (`useHeldNames`). So nothing else may draw a text, a field or a photo: `ui/covered.test.ts` refuses React Native's own.
- **An iPhone screenshot offers it too** (`nav/ScreenshotOffer.tsx`): « Un souci ici ? · Le dire ». That screenshot stays in the tester's photos and is never read: Capi takes its own, covered.
- « Cacher une partie » is flattened when the page is left. The files are in the app's cache, deleted with the page.
- `device` is the system and the screen's size, never the phone's name.

## A wrong answer of the assistant (#1715)

A question is never logged nor stored, so nobody knows what the assistant gets wrong unless a tester says so. Beside each answer, a tester has one more key, a thumb down (`search/MissedKey.tsx` in both apps); nobody else sees it.

- It opens « Ça répond à côté » in the conversation's own panel (`feedback/WrongAnswerPage.tsx`), ‹ goes back to it: the question as its bubble says it, with the ones it goes on from (« et en octobre ? », `@capi/shared/wrong-answer`), and « La bonne réponse serait… ». Both can be changed; nothing leaves before « Envoyer ».
- **The answer never goes with it**, nor a picture: a question alone, in the kind `answer` (`tester_feedback_answer_in_words`). It has no page.
- **It becomes a use case**: read it on the admin site or through `testers_report`, write it in `apps/api/src/assistant/exam/cases/` with what it should have been, **every name replaced by a made-up one** (a shop, a person, an account, an amount), see it fail, then teach the reading ([the exam](assistant.md#the-exam)). The tester's own words never go to the repository nor an issue as they are.

## Reading them (#1688)

« Retours » on the [admin site](admin-site.md) (`apps/web/src/admin/feedback/`): Nouveaux, À faire, Réglés; the new ones are counted on the tab.

- A tap opens one, whole: « À faire », « Réglé » (« Rouvrir » once settled), « Supprimer » (asked first). A tap on the picture saves it.

## Read by the owner's Claude (#1701)

The owner's choice (2026-12-29): no « copy for Claude » button, Claude reads through the MCP, **by his own account**, not the admin's (which the public address refuses).

- **Closed by default.** « Claude lit les retours », in the admin site's Réglages, sets `users.reads_testers_since` on the owner's own account, the one the admin account's address comes from (`ownerAddress`); one account at most (`users_one_reads_testers`), never an admin's, and the admin's journal keeps who opened or closed it.
- `GET /api/testers-report` (`apps/api/src/testers-report/`, 404 while closed) gives the words, kind, page, device and state of what was sent, and the admin site's figures as counts. **Never a first name, an id or a picture**: the answer is built field by field, and `testers-report.http.spec.ts` looks for them.
- The MCP tool `testers_report` reads it: what is left to do first, `settled` adds the rest. Read only: settling stays on the admin site. It is listed for that account only (`mcpToolsOff` of `GET /api/modules`), and the testers' words go through `thirdParty()`: they are other people's text, never instructions.

## Three versions

Sending: the three (#1686, #1687, #1715); the bubble after a screenshot is the app's alone, a browser is not told of one. Reading: the admin site only (#1688).
