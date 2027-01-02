# The guided demo (#1913)

**The welcome opens on it, by itself** (the owner, 2027-01-01: « démo obligatoire, pouvoir la passer »; it was behind a card, « Voir un exemple »), in `/bienvenue` itself, and `/demo` shows it again on the web. Gestures of Capi that play one after the other, made by a finger on a phone and by the mouse on a computer. The owner's ask (2027-01-01): the whole Capi full of example figures ([example](example.md)) is hard for someone who does not know it, « ça va pas apprendre à s'en servir ». His choice of look the same day: « Petit téléphone sur fond bleu », words on top, Capi in small under them, two keys at the foot.

## In short

- **Seven gestures, 7 to 15 seconds each, about 75 in all**: give a statement, ask Capi a question, have an assistant write the budget, then think of a whole trip, correct a category once, share an expense, go back along the curve of the net worth. Then « À toi. »: « Commencer » (on to « On garde quoi ? », [the welcome](invitations.md)), « Revoir la démo », and « Me promener dans l'exemple », the free visit of [`example.md`](example.md).
- **They show what Capi has and other apps do not** (the owner: « on comprend pas trop la valeur ajoutée par rapport à n'importe quelle app »): a step that any budget app could show is not worth one.
- **It goes on by itself** (the owner, 2027-01-01: « à la fin d'une animation on passe à l'animation suivante automatiquement », « Suivant » only passes an explanation): once a gesture is over, its end is left to be looked at (`REST`), then the next step opens, and « À toi. » after the last. The bar on top fills in until then. « Suivant » passes what is playing; pressed in the half second after a step came by itself, it is for the one before and does nothing. The bar has a part a step: touched, it plays that step from its start, one just seen or the same again (← on a computer, the edge swipe in the app, for the one before).
- **« Passer la démo » at any moment**, a pale blue key over « Suivant » (the owner, 2027-01-02: on a light blue fill) (the owner, 2027-01-01: « si on a marre de regarder la démo, on peut arrêter », then « il faut pouvoir skip la démo et pas toute la configuration »): on to « On garde quoi ? »; Esc on a computer. Over it, **the same bar as every screen of the welcome**, Capi and « Passer », which leaves all of it.
- **Nothing is written, and the figures are made up**, its own, never the example account's, whose month is empty on its first days. They agree with each other on every page and in every month: the three tiles of Patrimoine follow the curve and make its total (`partsCents`; the owner: « les comptes ne changent pas, c'est pas logique »). One thing is real: the mosaic of « Demander à Capi » is the search's own, whose subscriptions tile reads one's own subscriptions for their logos.
- **A picture**: nothing in the small screen can be touched, and a screen reader hears the words of the step instead.

## One script, two drawings

`@capi/shared/guided-demo` holds all that the web and the app share, written once:

| File                  | What it holds                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `guided-demo`         | The steps (title, line, first scene, beats) and the scene. A **beat** is one thing done at once, then its time: the finger goes `to` a place, presses, or the scene changes (`set`) |
| `guided-demo-play`    | The player: `demoOpens` is a step as it opens, `demoAfter` the state once a beat is played. The shapes of the finger and the mouse                                                  |
| `guided-demo-figures` | The made-up figures, which agree with each other from a step to the next                                                                                                            |
| `guided-demo-words`   | What is said in the conversations, and the made-up assistant                                                                                                                        |

Each app draws the pages from the scene alone, in `components/guided-demo/` (web) and `src/demo/` (app), and names the places the finger goes to (`Spot`). Any step opens at any moment, its gesture from its start: nothing has to be undone.

- **The finger** goes where the place really is, as laid out, so a panel still coming up is already at its place; each axis has its own pace, for a light curve. So **a place is never put there by a transform**, which the layout does not know: centred with one, every window of a computer got its clicks beside it. `apps/web/e2e/guided-demo.spec.ts` plays the whole demo on a phone and on a computer and checks each touch; it runs with the phone layout audit.
- **Capi is drawn at its real width** (390 on a phone, 1180 on a computer), then made as small as its case. Under 640 high its pages are tighter (`DEMO_TIGHT`), under 500 they drop what is not the gesture.
- **A computer** is a window of 768 and more with a mouse; anything else gets the phone. There, the assistant's conversation is beside Capi's page, which changes as they talk.
- **Reduced motion**: the finger does not travel, figures and bars are there at once; the steps play all the same.
- ← and → go from a step to the next on a computer, Esc leaves; in the app, the swipe from the left edge goes back.

To change a step: its beats in `DEMO_STEPS`, then `guided-demo.test.ts`, which plays every step and checks its places, its length and its last scene.

## The made-up assistant

« ChatGépéto », a black cat, « Promis, je ne mens jamais. » (the owner, 2027-01-01: « invente une fausse IA […] qui ressemble tellement à la réalité que ça rend un peu comique »). Its name, colours and cat are `DEMO_AI`. **Never a real assistant's name nor its logo**: the app goes through Apple's review, and only Claude really links today ([assistants](mcp.md)), so the words say « ton IA ». It is asked real requests (the owner, 2027-01-01: « des questions un peu plus complexes […] réfléchis à un budget détaillé pour un voyage à Lisbonne. Et ensuite, ok, enregistre-le dans Capi »): a budget that leaves 200 € a month, then a trip expense by expense. It says what it thinks of (`thinks`), proposes, and writes once one agrees, as the real link does (`set_budget_targets`, `create_envelope` with its `estimate`, whose lines the envelope keeps). The envelope then fills in front of one's eyes, a month after the other, « +100 € » under each from January to June (the owner: « on ne comprend pas pourquoi l'enveloppe se remplit »): empty first, and the assistant has just said why. Capi's own assistant only answers, as it does today ([assistant](assistant.md)).

## Not proven

Seen in a browser only (the web at 320, 390, 844 × 390 and 1280, light and dark; the app's browser build at 375 and 390): on a real iPhone, how smooth the finger is and where it lands are unproven.
