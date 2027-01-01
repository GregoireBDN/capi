# Phone app: Session and signing in

Part of the phone app's doc: [index](../mobile-app.md).

## Session

The app uses the web app's cookies, unchanged. `lib/session-fetch.ts` is the client's `fetch`:

- it gives up after 10 seconds;
- a 401 renews the session once, shared by the requests refused together, then sends the request again;
- only a 401 of the renewal means signed out. No answer or a server error shows « Capi ne répond pas », never the sign-in screen (#292).

Every failure reaches the screens as an `ApiError` with its `status` (0: no answer). `saveFailure` turns it into the panel's words: no answer, data locked (423), or the error's number. A write with a `key` goes through `sendAgain`, twice more when it got no answer.

**Where the cookies live** (#1332): in the iPhone's Keychain, not in the system's cookie file, which is plain in the app's folder and in the phone's backups. `lib/cookie-jar.ts` writes the `cookie` header and keeps what each `set-cookie` says (session, renewal, data key); `lib/device.ts` stores them, one entry per server, under `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: encrypted by the phone, never in a backup nor on another phone. The browser build leaves them to the browser.

## Signing in (#1332)

The same routes as the web app; passkeys come with #1351, Apple with #897. Screens in `src/app/`, their parts in `src/auth/`.

| Screen          | What it does                                                                                                                                                                                                                                                                                                                                                                |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/connexion`    | On the blue (`AuthFrame bare`, the surface `blue` of `lib/theme.ts`: every component reads as usual, a card takes the page's colours back). Email and password, « Compte démo » off production; then the second step (email code, authenticator, recovery code). The admin account opens in its browser site only: « Ouvrir Capi Admin » (`auth/AdminElsewhere.tsx`, #1764) |
| `/oubli`        | Asks for the reset link, which opens in the browser                                                                                                                                                                                                                                                                                                                         |
| `/inscription`  | The invitation, opened by a tap on its link ([below](#an-invitations-link-opens-the-app-1666)) or pasted, then name and password                                                                                                                                                                                                                                            |
| `/verification` | An account whose email is not verified waits here; it asks again every 4 seconds and moves on by itself. The email's link, tapped on the iPhone, opens the app, which sends it from its own session (#1747, `lib/verify-link.ts`, kept in memory until this screen is there: after the sign-in when signed out)                                                             |
| `/bienvenue`    | After a sign-up only: the welcome's four steps, as on the web ([below](#the-welcome-1537))                                                                                                                                                                                                                                                                                  |
| `/demo`         | « Voir un exemple »: the [guided demo](../guided-demo.md), from the welcome's first screen                                                                                                                                                                                                                                                                                  |
| `/ouvrir`       | A session without its [data key](../data-key.md): the password opens it, without signing out                                                                                                                                                                                                                                                                                |

- **Proof of work** (#567): solved on the phone in plain JavaScript (`lib/proof-of-work.ts`), in short slices so the screen stays alive; asked after a wrong try, and searched while a form that always needs one is filled.
- **Google does not sign in to the app** (#1666, `GOOGLE_SIGNS_IN` in `auth/google-offer.ts`): Apple's guideline 4.8 wants an equivalent login beside a third-party one, and Apple's is #897. Nobody is left out: Google never opened the data without the password (ADR 0012), so the same account comes in with its email, its password and the usual second step. An account linked on the website still sees « Google » in Sécurité and can unlink it there; « Photo Google » stays, it signs nobody in. The code is kept behind the constant: with it on, Google opens in the system's sign-in window, then the password opens the data key, the trip bound to the app that began it ([how](../auth-and-sessions.md#sign-in-with-google-896-adr-0012)).
- **`/ouvrir`** opens by itself once after the app starts locked; closed, it waits in Réglages › Sécurité.
- **`/cle-de-secours`** (the recovery key) never opens by itself (the owner, 2026-12-31: asked at sign-up only): it is the welcome's last screen ([below](#the-welcome-1537)), then a full blue screen opened from Réglages › Sécurité ([the rule](../data-key.md#screens)). `useFirstStep` of `app/(onglets)/_layout.tsx` opens the two others.
- **`/message`** (#1850): the admin's message for this opening, one at most, opened by `useMessage` over the tabs, never by a panel nor right after the welcome ([announcements](../announcements.md)); « Saisie automatique » (#1866) when there is none, from iOS 27.
- New terms to accept are still shown by the web app only.

**Face ID** (`auth/LockGate.tsx`): asked when Capi opens with a session and after a minute away (`lib/lock.ts`), over whatever was open, panels and drafts included. When Capi opens it is asked once the [opening](opening.md)'s cover is gone, and « Mets à jour Capi » is under the lock like every other screen. The phone's code stands in for Face ID; a phone without a code is not locked. On by default, off in Réglages › Sécurité after Face ID passes. In the app switcher iOS shows Capi blurred. In Expo Go the phone may ask for its code instead of Face ID: only the installed app (#1349) carries Capi's own permission text.

**Signing out** ends the session on the server, empties the Keychain entry and everything read, and puts the theme, the discreet mode and the lock back to their first state. Without network the phone forgets the session all the same; the server's ends after 30 days unused, or from Réglages › Sécurité › Appareils, in the app or on the web.

### What a lost phone exposes

- **Phone locked**: nothing. The Keychain entry and the app's folder are encrypted by the phone's code.
- **Phone unlocked, in someone's hands**: Capi asks for Face ID or the phone's code. Within a minute of the last use it opens where it was. The lock is a screen, not encryption: the cookies are not tied to Face ID.
- **Phone unlocked and broken into** (jailbreak, forensic tool): the session and the data key's cookie can be read, so the account's data too, until the session is ended.
- **What to do**: Réglages › Sécurité › Appareils, from another device, sign that one out; its cookies stop working at once. Nothing else of the account is stored on the phone: figures are held in memory only, but for the one entry being typed in the add panel (#1334), kept in the Keychain until it is saved or dropped, and forgotten on sign-out. The archive of « Mes données » (#1347) is written to the app's cache only for the time of the share sheet, then deleted.
- **Deleting the app does not empty the Keychain** (iOS keeps it): sign out before giving the phone away, or erase the phone.

## An invitation's link opens the app (#1666)

`https://capi.gbodin.cloud/inscription#code=…`, tapped in the email, opens « Sur invitation » in the installed app with the invitation already read; `+native-intent.ts` moves the code from the fragment, which the router drops, to the page (`invitationPage` in `lib/invitation.ts`).

- **The two sides**: the app asks for the site (`linkedDomains` in `app.config.ts`, production only) and the site names the app (`/.well-known/apple-app-site-association`, `apps/web/src/lib/app-links.ts`), for `/inscription` with a code and `/verify-email` with a token (#1747: that link counts only from the session of its account, the app's when the account was made there) and nothing else: a password's link stays the website's.
- **It works once Capi is public** (#579): Apple's servers read the site's side, never the phone, and they cannot reach the tailnet. Until then, and on a phone without the app, the link opens the website as before. An app installed earlier looks again about once a week: a tester installs after the go-live.
- **No answer to « Créer mon compte »** (#1916): tapping again gets into the account, [even when the first try had made it](../invitations.md).
- **A link the owner shares** (#1693, [how](../invitations.md#a-link-to-share-1693)) opens the same page, where the friend types their own email (locked when the invitation was emailed); `/verification` then waits for the address before the welcome.
- **Someone already signed in** stays where they are: the page is for a phone without a session.
- Neither Expo Go, the browser build nor a simulator shows the tap itself: only the installed app, once public. `lib/invitation.test.ts` holds what comes after it.

## The welcome (#1537)

The web's four steps ([invitations › The welcome](../invitations.md)), in the owner's « Plein bleu » (2026-12-27), built in `src/welcome/` and `src/app/bienvenue.tsx`; the rules come from `@capi/shared/welcome`.

A swipe from the left edge goes back one screen of the welcome (`welcomeStepBefore` in `@capi/shared/welcome`, which the web's back key follows too, #1589), never out of it: the route's own back gesture is off (`gestureEnabled: false`), and only « Passer » leaves (the owner, 2026-12-28).

« Relier ma banque » leaves for the bank's page; its answer opens the welcome again on « Tes comptes » ([the rule](../invitations.md)), `welcome/AccountsStep.tsx`. A browser build loads again on the way back, so `lib/welcome.ts` keeps what it waits for in the tab's store there, in memory on a phone.

- **Screens**: where the operations come from (« Déposer un relevé » asks the bank, then shows its export guide on blue screens (#1594) with « J’ai déjà mon fichier » under its two places, and the phone's file picker opens from there; « Taper mon solde » asks the bank too, then the figure; the first account carries that bank; « Relier ma banque » paled with « Bientôt » until a bank can be connected, then the bank's panel), « Capi lit » (the import's preview: « Continuer » confirms, « Annuler » drops it; a preview with something to decide, or an unknown format, leaves for the statement's own page or Relevés), « Ton mois » on the pale page (`GET /api/welcome/summary`), « Tu as » (`welcome/WorthStep.tsx`, #1910: the total, its bar and eight kinds one a line; `welcome/CryptoStep.tsx` for the cryptos, [their journey](../crypto-add.md), `welcome/TitlesStep.tsx` for a PEA or a compte-titres, #1955: its titles one at a time, never its value), « On garde quoi ? » (`welcome/NeedsStep.tsx`, `welcome/NeedCards.tsx`, #1910: a card at a time pulled to the right or the left, « Retour » bringing it back with its answer, then the list to change), « Demande à ton IA » (`welcome/AssistantSteps.tsx`, #1910: Claude to link, ChatGPT and Gemini « Bientôt disponible »). The first screen opens on the example's card (`welcome/ExampleCard.tsx`).
- **The recovery key** (#1568, `welcome/KeyStep.tsx`): the last screen, after « Demande à ton IA » (whose key then reads « Continuer »), while the data is open and no key was typed back: why in one sentence of everyday words over the code not made yet (eight cases of stars), « Créer mon code » and « Plus tard », then the code in the same cases and its check on the blue (`settings/use-recovery-key.ts`); the same screen alone from Réglages › Sécurité (`app/cle-de-secours.tsx`, `Screen` with `onBack`); a sign-in older than five minutes is asked again on a white card (`Identity`). [The rule and the words](../data-key.md#screens).
- **Look**: every screen in the action colour but « Ton mois » and « Tu as »; what is written on the blue takes its colours from `useInk` (`welcome/ink.ts`), cards keep the theme's. Its own bar: Capi's name and « Passer », which closes the welcome; four dots under the screen.
- **« Voir un exemple »**: the card over the three ways (`ExampleCard`, #1910) opens the guided demo (#1913, `/demo`, `src/demo/`), as on the web: [guided demo](../guided-demo.md). Its last screen offers the free visit (#1538): the blue frame around every screen (`nav/ExampleFrame.tsx`) and « Mettre mes chiffres »: [example](../example.md).
- **Screenshots**: the flow `bienvenue.yaml` plays the journey on the iPhone simulator, light and dark ([how](tests.md#adding-a-screen-to-the-screenshots)).
- **Motion**: a screen opens as a circle from the key just touched, over the one before kept as it was (`Layer`: a round window that grows, on the UI thread), its parts come up one after the other (`Rise`), the ring fills; with reduced motion nothing moves.
- Not done yet: a Maestro flow for the journey.
