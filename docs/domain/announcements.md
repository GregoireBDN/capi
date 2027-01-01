# Messages at the next opening (#1850)

What the admin shows some users the next time they open Capi: to whom, from when, for how long. The owner's ask (2026-12-31): « c'est moi qui décide un petit peu de ce qu'ils vont avoir à leur prochaine ouverture », quickly set, for example « l'app est dispo, téléchargez-la » or the « Code anti-oubli » to everyone who has none.

## In short

- **A message is for people told by facts of their account**, never by anything of their money: a tester, the app never opened, no code, not here for two weeks, or picked one by one. The rule is `concerns` of `@capi/shared/announcements`, the same in the admin's count and in the API.
- **It never offers what someone already has**, whatever its audience: the app to who opened it once, the code to who typed it back.
- **One an opening, at most.** What is due next waits for the next opening.
- **The admin sees numbers** (« 4/6 l'ont vu »), and the first names it can pick from; never who saw it.
- **A sent message is not edited**: it is stopped or deleted, and another one is sent.

## The messages

| Kind   | Name             | What it does                                                        | Its usual people               |
| ------ | ---------------- | ------------------------------------------------------------------- | ------------------------------ |
| `app`  | « L'app est là » | Installs the iPhone app (`TESTFLIGHT_URL`); a QR code on a computer | « Ceux qui n'ont pas l'app »   |
| `code` | « Le code »      | Opens the « Code anti-oubli » ([data key](data-key.md#screens))     | « Ceux qui n'ont pas le code » |
| `text` | « Mon message »  | A picture, a title, a sentence, and a page to open if wanted        | « Tout le monde »              |

- **Days** are calendar days in Europe/Paris, both ends shown, 90 days at most.
- **« Une fois »** or **« Chaque jour »** until it is done. A written message is done once its key is touched; the app and the code are done once they are there.
- « Ceux qui ne viennent plus » and « Je choisis » keep the list of people of the day it was sent (`announcement_people`): whoever no longer comes is here again the moment the message could be shown.
- The app is offered on an iPhone and on a computer only: never in the app, on Android or on a tablet (`showsOn`). Without `TESTFLIGHT_URL` the admin can't send it.

## « Saisie automatique », by itself (#1866)

« Tu paies, Capi note »: the same blue screen invites iPhone users to note their payments without typing ([capture](phone-capture.md)). Nobody sends it (`capture-invite.service.ts`; the rules and the words are `@capi/shared/capture-invite`).

- **When all of this is true**: an account holds an operation (a charge only expected is none); Capi is opened on another day than the sign-up; « Quand je paie » never received a payment (`capture_ways`); the admin has no message for this opening.
- **It does not insist**: « Plus tard » brings it back once, 14 days later, then never again. « Activer » ends it at once, and opens « Quand je paie » at « Installer » (`/settings/capture?pour=apple_pay` on the web, `/raccourci?pour=apple_pay` in the app).
- **iPhone only, from iOS 27**. The app knows its version, and shows nothing below it. On the web Safari says its own, the same as the system's, while the system's stays frozen at 18 (`iosOf`); opened from the home screen Capi can't read it, so the screen adds « Il faut iOS 27. ». **Nothing** on a computer, a tablet or Android.
- **The drawing** is three purchases already noted, without an amount; the API only asks whether an operation exists, never what it holds.
- **Admin**: Messages › « Tout seul », one switch, on by default (`PUT /api/admin/announcements/capture-invite`).

## Making one, on the admin site

`apps/web/src/admin/messages/`, the owner's choice of 2026-12-31, « Trois questions » (over writing on the phone itself, and everything on one page; a first version, the phone beside a list of settings, was not clear to him): one question at a time, the message on its phone beside it all along, drawn by the real `AnnouncementScreen`.

1. **« Que veux-tu montrer ? »**: the three messages as people would see them; a tap goes on. « Mon message » then asks its picture, title, sentence and key.
2. **« À qui ? »**: the groups, with how many each holds, or people one by one.
3. **« Quand ? »**: from when, for how long, once or each day, then a key that says how many: « Envoyer à 6 personnes ».

The question is in the address (`?step=who`): the browser's back, the page's « ‹ » and the bar above go one question back, what was set kept. No new version of the app is ever needed to send a message.

**The picture** is any image the browser opens, picked or dropped on the page. `image.ts` shrinks it there to 1200 px at most and one JPEG under 300 KiB (what was see-through turns white); the API checks it again and drops its metadata (`announcement-image.ts`), and the database refuses another format, weight or size. People see it whole, whatever its shape. It is read on its own, never with the admin's list.

**Messages** lists them: En ce moment, Prévu, Finis, a box a person who saw it. A tap opens one, to stop it or delete it.

## What people see

The welcome's own blue over the whole screen (the owner's « Écran bleu entier », 2026-12-31, over a card on the home page and a window): one title, one picture, one white key, « Plus tard ».

- **Web** (`components/announcements/`): asked once the data is open on this device. **App** (`src/announcements/`, the `/message` screen): the same, over the tabs only.
- **An opening** is Capi started, or come back to on another day.
- **Never in the way**: not after the welcome nor while it waits, not over new terms (web), not on the example account, not over a panel of the app. The admin account has none.
- The words of the ready-made messages are `announcementWords`, one text for the three versions.

## What is kept

`announcements` (the message, with its picture), `announcement_people` (whom it names), `announcement_views` (who was shown it, the last day, and whether it is done), all three outside the private tables ([data model](../architecture/data-model.md)); `users.app_opened_at` is the first time the phone app asked for a message, set for those already seen in it by the migration.

- `capture_invites` (#1866): a private row per user, how many times the invitation was shown (twice at most), the last day, whether its key was touched; it goes with the account. `stopped_invites` is the admin's switch: no row while it is on.
- `AnnouncementRetentionJob` deletes a message, with who saw it, 90 days after its end; the account's deletion takes its own rows. « Télécharger mes données » holds them.
- Routes: `POST /api/announcements/next`, `PUT /api/announcements/:id/view` for the user; `/api/admin/announcements` for the admin (session and `AdminGuard`, never an access token).

## Try it

`pnpm db:demo` makes four messages on the [admin site](admin-site.md), two of them running for the friend `amitest@finances.test`; on a pull request's preview, for `usertest@finances.test` too, one an opening. They are not shown to `usertest` elsewhere, so no test meets them. On a preview « Quand je paie » is also left to set up (`leaveCaptureToOffer`): « Saisie automatique » comes at the third opening, on an iPhone.
