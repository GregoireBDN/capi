# The guided demo (#1913)

« Voir un exemple », the card over the three ways of the welcome's first screen, opens a demo: « Suivant » plays one gesture of Capi, made by a finger on a phone and by the mouse on a computer. The owner's ask (2027-01-01): the whole Capi full of example figures ([example](example.md)) is hard for someone who does not know it, « ça va pas apprendre à s'en servir ». His choice of look the same day: « Petit téléphone sur fond bleu », words on top, Capi in small under them, « Retour » and « Suivant » at the foot.

## In short

- **Seven gestures, 4 to 12 seconds each**: give a statement, ask Capi a question, have an assistant write the budget, then think of a whole trip, correct a category once, share an expense, go back along the curve of the net worth. Then « À toi. »: « Mettre mes chiffres » (back to the three ways), « Revoir la démo », and « Me promener dans l'exemple », the free visit of [`example.md`](example.md).
- **They show what Capi has and other apps do not** (the owner: « on comprend pas trop la valeur ajoutée par rapport à n'importe quelle app »): a step that any budget app could show is not worth one.
- **« Quitter » at any moment** (the owner, 2027-01-01: « si on a marre de regarder la démo, on peut arrêter »): over every gesture, on the right, one touch back to the welcome's three ways; Esc on a computer.
- **Nothing is read and nothing is written**: made-up figures of its own, never the example account's, whose month is empty on its first days. No request leaves but the one that opens the free visit.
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

- **The finger** goes where the place really is, as laid out, so a panel still coming up is already at its place; each axis has its own pace, for a light curve.
- **Capi is drawn at its real width** (390 on a phone, 1180 on a computer), then made as small as its case. Under 640 high its pages are tighter (`DEMO_TIGHT`), under 500 they drop what is not the gesture.
- **A computer** is a window of 768 and more with a mouse; anything else gets the phone. There, the assistant's conversation is beside Capi's page, which changes as they talk.
- **Reduced motion**: the finger does not travel, figures and bars are there at once; the steps play all the same.
- ← and → go from a step to the next on a computer, Esc leaves; in the app, the swipe from the left edge goes back.

To change a step: its beats in `DEMO_STEPS`, then `guided-demo.test.ts`, which plays every step and checks its places, its length and its last scene.

## The made-up assistant

« ChatGépéto », a black cat, « Promis, je ne mens jamais. » (the owner, 2027-01-01: « invente une fausse IA […] qui ressemble tellement à la réalité que ça rend un peu comique »). Its name, colours and cat are `DEMO_AI`. **Never a real assistant's name nor its logo**: the app goes through Apple's review, and only Claude really links today ([assistants](mcp.md)), so the words say « ton IA ». It is asked real requests (the owner, 2027-01-01: « des questions un peu plus complexes […] réfléchis à un budget détaillé pour un voyage à Lisbonne. Et ensuite, ok, enregistre-le dans Capi »): a budget that leaves 200 € a month, then a trip expense by expense. It says what it thinks of (`thinks`), proposes, and writes once one agrees, as the real link does (`set_budget_targets`, `create_envelope` with its `estimate`, whose lines the envelope keeps). Capi's own assistant only answers, as it does today ([assistant](assistant.md)).

## Not proven

Seen in a browser only (the web at 320, 390, 844 × 390 and 1280, light and dark; the app's browser build at 375 and 390): on a real iPhone, how smooth the finger is and where it lands are unproven.
