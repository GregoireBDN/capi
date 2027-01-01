# Phone app: Opening

Part of the phone app's doc: [index](../mobile-app.md).

## In short

From the launch screen to the first page, Capi is never empty (#1529). A cover lies over the app from the first frame, with the launch screen's mark at the same place; its blue dot bounces at the foot of the « C » while the letters load and the server names the user. Then the mark opens into the name: the dot bounces on the « a », on the « p », and stops over the « i », each letter coming up as the dot flies to it, and the name goes to the next page.

- **One gravity** for the three bounces (`launch/hops.ts`): each lasts as the square root of its height, the dot leaves from where its waiting bounce had it, flattens where it lands, and the letter gives way under it. The « a » only comes once the dot is over it: it stands where the dot waits.

| The first page                       | How the cover leaves                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| Draws the name (sign-in, the lock)   | The dot grows until the screen is blue, then the name travels to the page's own (`carry`) |
| Does not (home, « Hors ligne »)      | The name melts into the page (`dissolve`)                                                 |
| An error screen                      | The mark fades, unopened: a failure is not announced by the name (`fade`)                 |
| Any, with « Réduire les animations » | The cover only fades, and the dot does not bounce                                         |

- **Before a blue page** (the sign-in and the lock, the owner's « Tout bleu », 2026-12-30): the dot grows from the « i » until the whole screen is in the action colour (0.5 second), the name turning to the blue's one type colour, dot included; then the name travels, and the page's parts come up once it has landed (`Arrives` in `auth/AuthFrame.tsx`). A page says it is blue by its surface (`SurfaceContext` `blue`, read by `ui/Wordmark.tsx` into the place it gives).
- **A fast answer is not held back**: the cover leaves as soon as the page is ready; the three bounces take 0.8 second and the leaving 0.4, and nothing waits for the waiting bounce to end.
- **« Réessayer »** on the opening's error screen, and on « Mets à jour Capi », brings the loader back over it, then asks the server. It is seen at least 0.6 second (`SEEN_AGAIN_MS`), so it never blinks, and leads to the page or to the error again.
- **The lock is under the cover**: the name travels to the lock's, and Face ID is asked only once the cover is gone (2026-12-30: asked under it, the phone's own question, its code full screen in Expo Go, hid the whole opening).

## How it is built

- `lib/opening.ts` holds the plain rules (`leavingBy`, `waitBeforeLeaving`) and the small store: whether the cover is on, `coverAgain()`, and where the pages draw the name. Tested in `opening.test.ts`.
- `launch/hops.ts` is the way of the dot and of the letters, plain figures in the font's units, tested in `hops.test.ts`; `launch/Scene.tsx` draws and moves it (Reanimated); `launch/Opening.tsx` ties it to the store and keeps the launch screen (`expo-splash-screen`) until the cover is drawn. The mark is 120 points wide, as `imageWidth` in `app.json`: change both together.
- `src/app/_layout.tsx` (`Opened`) says when the first page has arrived: the letters loaded, and the user named, the server failed, the app refused (426), or the gallery. The pages are only drawn once the letters are loaded.
- `ui/Wordmark.tsx` is the name on a page, drawn from the brand's paths (`@capi/shared/brand`, from `apps/web/public/brand/capi-nom.svg`), the same drawing as the cover's. It tells the store where it is and stays unseen while the cover carries its own there. A new page that starts with the name uses it and gets the travel for free.
- `auth/LockGate.tsx` draws the cover over the lock's, in the same window layer on an iPhone (`FullWindowOverlay`), inside **one view** that keeps their order: the overlay ignores the order of its own children and puts the last drawn on top, so the lock, drawn once the letters are loaded, hid the whole opening (the owner's iPhone, 2027-01-01: a blue page without its name, then the name at once).

A browser build shows the cover, the travel and the error path; the launch screen, Face ID and the layer over a half panel only exist on an iPhone. Expo Go shows its own launch screen before the cover.

The gallery plays it at `/galerie/ouverture`, towards a page with the name, one without, and an error.
