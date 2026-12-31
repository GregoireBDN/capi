# Messages at the next opening (#1850)

What the admin shows some users the next time they open Capi: to whom, from when, for how long. The owner's ask (2026-12-31): « c'est moi qui décide un petit peu de ce qu'ils vont avoir à leur prochaine ouverture », quickly set, for example « l'app est dispo, téléchargez-la » or the « Code anti-oubli » to everyone who has none.

## In short

- **A message is for people told by facts of their account**, never by anything of their money: a tester, the app never opened, no code, not here for two weeks, or picked one by one. The rule is `concerns` of `@capi/shared/announcements`, the same in the admin's count and in the API.
- **It never offers what someone already has**, whatever its audience: the app to who opened it once, the code to who typed it back.
- **One an opening, at most.** What is due next waits for the next opening.
- **The admin sees numbers** (« 4/6 l'ont vu »), and the first names it can pick from; never who saw it.
- **A sent message is not edited**: it is stopped or deleted, and another one is sent.

## The messages

| Kind   | Name         | What it does                                                        | Its usual people |
| ------ | ------------ | ------------------------------------------------------------------- | ---------------- |
| `app`  | « L'app »    | Installs the iPhone app (`TESTFLIGHT_URL`); a QR code on a computer | « Sans l'app »   |
| `code` | « Le code »  | Opens the « Code anti-oubli » ([data key](data-key.md#screens))     | « Sans le code » |
| `text` | « À écrire » | A title, a sentence, and a page to open if wanted                   | « Testeurs »     |

- **Days** are calendar days in Europe/Paris, both ends shown, 90 days at most.
- **« Une seule fois »** or **« Une fois par jour »** until it is done. A written message is done once its key is touched; the app and the code are done once they are there.
- « Ne viennent plus » and « Choisir » keep the list of people of the day it was sent (`announcement_people`): whoever no longer comes is here again the moment the message could be shown.
- The app is offered on an iPhone and on a computer only: never in the app, on Android or on a tablet (`showsOn`). Without `TESTFLIGHT_URL` the admin can't send it.

## Making one, on the admin site

`apps/web/src/admin/messages/`, the owner's choice of 2026-12-31, « Téléphone et réglages » (over a sentence to fill in, and a list of groups): the phone as people will see it, drawn by the real `AnnouncementScreen`, beside three tiles (the kind) and four rows (« Pour qui », « Dès », « Pendant », « Montrer »), the faces of who will see it, and a key that says how many: « Envoyer à 6 personnes ». Everything is chosen to begin with: the app to who lacks it is one tap.

**Messages** lists them: En ce moment, Prévu, Finis, a box a person who saw it. A tap opens one, to stop it or delete it.

## What people see

The welcome's own blue over the whole screen (the owner's « Écran bleu entier », 2026-12-31, over a card on the home page and a window): one title, one picture, one white key, « Plus tard ».

- **Web** (`components/announcements/`): asked once the data is open on this device. **App** (`src/announcements/`, the `/message` screen): the same, over the tabs only.
- **An opening** is Capi started, or come back to on another day.
- **Never in the way**: not after the welcome nor while it waits, not over new terms (web), not on the example account, not over a panel of the app. The admin account has none.
- The words of the ready-made messages are `announcementWords`, one text for the three versions.

## What is kept

`announcements` (the message), `announcement_people` (whom it names), `announcement_views` (who was shown it, the last day, and whether it is done), all three outside the private tables ([data model](../architecture/data-model.md)); `users.app_opened_at` is the first time the phone app asked for a message, set for those already seen in it by the migration.

- `AnnouncementRetentionJob` deletes a message, with who saw it, 90 days after its end; the account's deletion takes its own rows. « Télécharger mes données » holds them.
- Routes: `POST /api/announcements/next`, `PUT /api/announcements/:id/view` for the user; `/api/admin/announcements` for the admin (session and `AdminGuard`, never an access token).

## Try it

`pnpm db:demo` makes four messages on the [admin site](admin-site.md), two of them running for the friend `amitest@finances.test`; on a pull request's preview, for `usertest@finances.test` too, one an opening. They are not shown to `usertest` elsewhere, so no test meets them.
