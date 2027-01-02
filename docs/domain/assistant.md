# The assistant (#1667)

A field where the user asks Capi something in their own words, and Capi answers with its own figures. **No paid AI, no key**: a request is recognised by comparing it with example phrases, never written by a model. What it cannot do goes to the user's own Claude (the MCP server, [`mcp.md`](mcp.md)).

Being built: a question is understood (#1668), answered (`POST /api/assistant/ask`, #1671) in a conversation (#1670), or handed over to Claude (#1673). A figure over several months is drawn (#1674). A budget, an envelope and the money put in one are prepared (#1675), and an operation, a sharing, a repayment (#1929), a subscription that stops, an operation filed, a trip, an investment's value and what someone paid (#1936). An answer is read aloud (#1677), a question said aloud (#1678). A file is given to it (#1676). Left: the app's own microphone (#1678).

## In short

- **It recognises, it does not write.** Every answer is built by Capi from the services the pages use, so a figure is right or absent, never made up.
- **Not sure means asking.** Sure, it answers; likely, it answers and offers what else it may have been; under that (`likelyFrom`), it only offers up to three requests, and « Demander à Claude ».
- **Nothing found is said, never replaced**: « Rien depuis le 1er décembre 2025 pour « Zara » », not the month's total.
- **A question is never stored nor logged**, whole or in part (Privacy rules): it travels in the body of a `POST`, since the request log keeps addresses. The one thing kept is a word the user explains themselves ([below](#the-users-own-words-1712)).
- **The example phrases' exam is never taught.** A phrase of `exam/phrases` never goes into `phrases/` (spec).

## How a question is understood

Code: `apps/api/src/assistant/reading/`, one entry, `readQuestion` (`read.ts`). It reads **the whole sentence**, never a nearest example alone (rewritten 2026-12-29 after « j'ai l'impression qu'il est un peu con »: his meal card was answered with the total of every account).

1. **Words are mended** (`typos.ts`, `spelling.ts`): « depenser avce » is « dépensé avec ». The user's own names are never mended into something else.
2. **What is said is taken out, one after the other** (`sentence.ts`, `details.ts`), so that no word is read twice:
   - the amount (« 42,50 € », « cent vingt euros »; exact cents, never `parseFloat`), or a range (« plus de 50 € »);
   - the days (« hier », « en novembre », « sur 6 mois », Europe/Paris);
   - the account, by its name, its bank or **what people call it** (`account-words.ts`: « ma carte resto », « mon livret », « ma PEA »); several of one type said together are all counted (`accountType`);
   - the category (`category-words.ts`), the person, the envelope, the subscription, the shop (`shops.ts`: the ones the user really pays, typos forgiven, or the new name after « chez »);
   - **several things at once** (`several.ts`): « courses et restos » are added up, one row each, « tout sauf le loyer » takes the rent out;
   - **what is asked of the figure** (`measure.ts`): how many times, on average, the biggest, the last, compared with, the share; and « par mois », « par magasin ».
   - **whether, or the next time** (#1714): « mon loyer est passé ? », « j'ai déjà payé… ? » (`done`), « je tiens mon budget ? » (`within`, `over`), « quand est-ce que je touche mon salaire ? » (`coming`, against « quand j'ai touché », `when`); « quel jour je dépense le plus » is a habit (`weekday`), « quel jour j'ai le plus dépensé » one day (`day`).
3. **Which request** (`rules/`): `knowing.ts` for what is asked (`planned.ts`: budgets, what is owed or to come), `doing.ts` for what is to be done; the first rule that fits wins. When none does, the question is compared with the 966 example phrases of `phrases/` (`recognise.ts`, by the words they share; [no engine](#no-engine-1669)).
4. **A broad question** (#1809; `broad.ts`): « des infos sur… », « parle-moi de… », « dis-moi tout sur… » are taken out first, and only say that all there is on a thing is asked. They never go on from the question before, unless they point back (« dis-moi tout là-dessus »).
5. **A question that goes on** (« et sur 6 mois ? », « et par mois ? ») keeps what the one before was about and changes what it says.

6. **What was read, and what was not, is said** (#1711; `said-words.ts`, `typed.ts`), in the question's own words: those of the account and of the days, and the ones the answer leaves out.
   - `narrowed-by.ts` says what each request does with what a question names: a budget has no account, so « mon budget courses avec ma carte resto » leaves « ma carte resto » out.
   - `beside.ts` lists what no bank says (« en ligne », « sans contact », « à l'étranger », « pro »). They are taken out before the names are read: « mes achats sur internet » is not the Internet bill.
   - An unknown word beside what is named (« à Lyon », « pour le ski ») is left out and said; alone, it is looked for (« pour le chat », « combien me coûte la piscine »), never replaced by the total. It can be explained ([below](#the-users-own-words-1712)).
   - Nothing is said of what changes nothing: « mes abonnements **ce mois-ci** », « **mon compte** à la fin du mois ».

**« Voiture » is a car first** (#1809, the owner on « donne-moi des infos sur mes voitures », answered « Rien en décembre pour « Transport » »): with cars in Voitures, the word, a car's own name or « compteur » is about them (`cars.ts`, `isOfCars`). What is asked beside it keeps its meaning: « l'assurance de la voiture » is Assurances, « combien coûte ma voiture par mois » is Carburant. Without cars it is Carburant too (`WIDER_WORDS`), and Transport only says « transport ».

A name said as well as another is left out, never guessed. Labels and names are encrypted, so shops are added up in the API, never in SQL (`transactions/merchant-totals.ts`).

« Fin du mois » and « par mois » are not days: the first is the forecast, the second a rhythm. « Depuis le début du mois » is this month, « depuis le début » alone is since ever. A month's name is the last one of that name. **Days that follow each other are added up** (« en septembre et octobre », `joined`); « mars et octobre » is March, and « octobre » is said to be left out.

## How it answers

`assistant.service.ts` reads the question, checks the module, then asks the `AnswerBook` (`answers/`), one function per request. Each calls the service of the page and says where the figure is (`link`):

| Request                                                        | Figure of                                                                          |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Spending, income, operations                                   | Opérations (`TransactionsService.summary`, `list`, `categoryTotals`)               |
| What was paid back                                             | The refunds of Opérations, never a category (#1834)                                |
| Budget                                                         | Budget, the whole month or one category                                            |
| End of the month                                               | The forecast (`ForecastService`): it has no page, the answer is it                 |
| Subscriptions, one of them                                     | Abonnements (the user's own part of a shared one)                                  |
| Accounts, one of them, worth                                   | The dashboard                                                                      |
| Envelopes, one of them                                         | Réserves, by any name (« mes enveloppes », « ma cagnotte », « mes tirelires »)     |
| Savings of a month                                             | Bilan (`answers/review.answers.ts`)                                                |
| A month, a year                                                | Its bilan: saved or overspent, spent out of received                               |
| Investments, one account                                       | Patrimoine (`answers/holdings.answers.ts`): value, gain or invested                |
| Crypto, one coin                                               | Patrimoine; a coin's price is the last known one                                   |
| Payslips                                                       | Salaire: the payslip's own figures, never the bank's                               |
| Cars, one of them                                              | Voitures: fuel, last reading, cost a km (`answers/cars.answers.ts`)                |
| « Comment vont mes finances ? »                                | Accounts, spent, budget, end of the month, owed, to do (`overview.answers.ts`)     |
| Km and shared fuel                                             | The fuel month of a person's page (`FuelService.months`)                           |
| Dividends                                                      | The PEA's or compte-titres' page: information only, never an income                |
| Documents                                                      | Documents, by their name, while the vault is open                                  |
| Statements                                                     | Relevés: how far each account goes                                                 |
| Who owes what, one person                                      | Remboursements                                                                     |
| What is left to do                                             | À faire                                                                            |
| A budget, an envelope                                          | No figure: [prepared](#what-it-prepares-1675), the user saves it                   |
| An operation, a sharing, money paid back                       | No figure: [prepared](#an-operation-a-sharing-a-repayment-1929), the user saves it |
| A subscription that stops, a category, a trip, a value, a debt | No figure: [prepared](#what-the-other-pages-write-1936), the user saves it         |
| Everything else                                                | No figure: the page where it is done (`page.answers.ts`)                           |

« Fais-moi une prévision » (#1551) has no page to open, so the answer says how the month ends (`answers/forecast-lines.ts`): what is on the account, « Factures » and « Rentrées » by name, then « Courses, sorties… », said to be an estimate. A guess to the cent would look known: the figure and the estimate are rounded (`roughly`, 50 €), and nothing shows its cents (`wholeEuros`). A line at 0 € is left out, and none is a key.

What is asked of operations besides their sum is `answers/operations.ts` (how many times, the biggest, the last, by shop) and `summed.ts` (an average, a comparison, « que d'habitude »); of subscriptions, `subscriptions.answers.ts` (how many, a year, the dearest, the next); of a balance, `worth-then.ts` (a past day, since when).

**What Capi keeps beside the money** (#1713, `payslips.answers.ts`, `trips.answers.ts`, `dividends.ts`, `documents.answers.ts`):

- « Mon salaire net sur le bulletin de novembre » is the payslip's; « mon salaire de novembre » and « il a augmenté ? » stay what the bank received.
- **The cars** (#1809): the fuel of the month, then a row each with its reading and its cost a km, then the parts of who shares them. Months that are shared are counted from the fills of Voitures, the ones before from Carburant in Opérations; a car alone starts the day the sharing does (nobody knows before which one was filled), and says so.
- A month of km is each one's km and part of the fuel; « combien Léa me doit pour l'essence » gives the part, not the km.
- **A document is found by its title, and a title is read only while the vault is open** in the session that asks (`session-documents.ts`; it counts as a use, as on Documents). Closed, Capi says to open it and gives nothing but how many there are. An access token never asks. « Ma facture d'électricité » also finds the papers named after the shops of that category; a month is the statement's, else the one the title says, else the day it was filed. No title is ever logged.

**Never an empty month alone** (#1809, `last-known.ts`): when no day was asked and this month has nothing, the last one with something answers, and says it: « dépensés en octobre, rien encore en novembre ». Nothing for a year: « Rien depuis le 1er décembre 2025 pour « Transport ». ». Days that were asked are kept, even empty.

**All there is on a thing** (#1809, `at-a-glance.ts`), for a broad question: the figure of the month, its last six months drawn, then « La dernière fois », « Par mois » (the average of ended months) and the year so far. A fact is a row without a mark; it is left out when it would say the figure again.

**Yes or no** (#1714, `answers/happened.ts`), when that is what is asked, in the figure's place:

- « Oui, le 1er décembre », « Oui, 4 fois »: this month, unless days are said.
- « Pas encore », and the day it is expected, from what comes back (`coming-back.ts`). A row Capi only expects (« Prévu ») is **never a yes**: its day gone, « Pas encore vu », and how far the statements go.
- « Non », and the last time; « Non, rien en novembre pour « Zara » ».
- What is paid once a year is a yes with its day, however far (« Oui, le 12 mars », « Prochain le 12 mars 2027 »).
- A budget, an account, an envelope, a person: « Oui » or « Non » before the same figure as without the question.

The next time (`when.ts`) is the next day of what comes back, else the last one there was. A weekday (`by-day.ts`) is an average over whole weeks, one-offs aside; neither it nor the day with the most counts the rent and the bills when nothing is named, and the answer says so.

- **The answer is data, not a sentence**: a title, an amount in cents or a few words drawn as big (« 12 fois », « Le 7 janvier »: `words`), what it is (« dépensés en décembre »), a gauge, rows, a link. No text holds an amount, so « Mode discret » hides them all; a row or a title names a thing by its kind and id, and the app gives it the mark and the page its search gives it.
- **Like for like** (`answers/compared.ts`): a month not all there is compared on the same days, and says which; an average leaves out the months not ended (`known-months.ts`).
- **What is not found is named**: « Pas de compte « Cartes cadeaux ». », « Personne ne s'appelle « Zoé ». », never the figure of everything.
- **« Et en novembre ? »**: each answer returns what it was about (`about`), the app sends it back with the next question (`previous`). The API keeps nothing between two questions.
- **A choice** is the same question sent again with its `intent`; another account or other days, the same question with `instead` (`read-again.ts` lists them: the accounts the request can be asked of, the last six months and this year).
- **Few dates, each said once** (the owner, 2026-12-30: « beaucoup de fois décembre et beaucoup de dates différentes, je comprends pas très bien »), `period-words.ts`:
  - how far the statements go is said **once a conversation**, over the first question whose figure goes further: « Vos relevés vont jusqu'au 19 décembre », a tap opens Relevés (`knownUntil` of the reply, `statementsLine` of `@capi/shared/conversation`, `StatementsLine`). Not in each answer (the owner, the same day: « ça va se répéter à chaque message »);
  - only an answer that found nothing says it itself, as this may be why: « Pas encore vu », « Rien en décembre. », then « Après le 19, il manque votre relevé » (`missingWords`; the month only when the days asked do not name it), never a range: operations noted by hand can be dated after it;
  - « du 1er au 19 décembre », the month once;
  - a shop paid once gives its day in the figure's words (« dépensés le 5 décembre ») and no row that says it again;
  - an operation's day is a tile before its name, as on a calendar, with its month when it is not the one asked (`answerDay`, `@capi/shared/answer-day`; `DayMark`).
- « Le bilan du mois » is the last ended month; a month or a year with nothing in it says so.

## What it prepares (#1675)

« Crée une enveloppe Lisbonne de 800 € pour juin », « mets mon budget courses à 350 € », « mets 100 € dans vacances »: Capi asks for what is missing, one question at a time, then shows a card with one key. **Nothing is written before that key is tapped**, and there is no write route of the assistant's own: each app saves through the page's (`PUT /budgets/:categoryId`, `POST /envelopes`, `POST /envelopes/moves`). Code: `apps/api/src/assistant/drafts/`, `PreparedCard` in both apps, `@capi/shared/prepared-entry` for its words, `@capi/shared/save-entry` for its bodies.

- **The draft** (`draft` of the reply) is what was said so far; the app sends it back with the next message, as `previous`. The API keeps and logs nothing of it. Once nothing is missing, `prepared` has all that the key saves.
- **What is said next completes or corrects it** (`completed.ts`): « 2 000 € », « cet été », « plutôt 400 », « appelle-la Tokyo ». The newest card alone keeps its key. A message about something else is answered as if there were no draft; « laisse tomber » drops it.
- **An amount is exact to the cent**, never guessed: « 1 200 € par an » is 100 € a month, « 50 € par semaine » is asked again. A bare number counts only where an amount is asked (« iPhone 17 » is a name).
- **A day is always to come** (`due.ts`), unlike the days of a question, always past: « en juin » is the next one, its last day; a season ends with its last month.
- **A budget**: the category, then the amount, with « Aujourd'hui » and « D'habitude » (the last three full months); « baisse de 50 € » starts from the one in effect; « dès mars » starts it later.
- **An envelope**: its name in the user's own words, the total, the day; « Je ne sais pas » and « Pas de date » are answers. So much a month makes the total by its day. Its icon, colour and categories come from `ENVELOPE_TEMPLATES`. « Un budget de 800 € pour Lisbonne » is an envelope: it is spent once. A name already taken leads to that envelope.
- **Money put aside** comes from the account that is named, else from the one with the most available, never more than that.
- **Never prepared**: ending a budget, taking money out of an envelope, deleting one. The answer leads to the page.

### An operation, a sharing, a repayment (#1929)

Saved by `POST /transactions/manual`, `PUT` of an expense's shares, and the link of a repayment: the routes of their pages.

- **An operation** (`operation.drafts.ts`): « note 31 € de courses hier ». The amount, the category, the day, today when none is said; a day to come is refused. A shop is filed where its last one was. Without an account it goes on the one « + » starts with, and the card names it. The card's key has one `key`: sent again after a cut, it adds one operation.
- **A sharing** (`share.drafts.ts`): the newest expense nobody shares yet that fits what was said, with two others as pills. Their part is what was said (« un tiers », « 30 % », « 10 € pour lui »), else the person's usual part, else half; thirds are exact to the cent. An expense that is not in Capi, with its amount, is added and shared by one key; if only the sharing fails, the card says so. « Avec Léa » alone shares nothing: it is offered as a pill. A category's own sharing (#1879) is shown, and nothing more is sent.
- **A repayment** (`repayment.drafts.ts`): who, how much or « Tout », then how. The transfer is looked for among the statements by the person's name and the amount; one that no statement has yet is not noted, the answer leads to Relevés. Without a transfer it is dated of its day. The items that add up to it are paid, else the oldest first, never more than what is owed, and the two ways never offset each other (#1230).
- **Never prepared**: money let go, a sharing set for good. The answer leads to the page.
- A person is never taken for a shop (`thing-said.ts`): their name is in the labels of their transfers too.

### What the other pages write (#1936)

Saved by the routes of those pages too: no write route of the assistant's own, and nothing is deleted from it.

- **Several people** (`people-said.ts`): « partage le resto avec Léa et Hugo » makes equal parts, the user's own included; « 10 € chacun » is each one's, « ils me doivent la moitié » is all of them together. Said next: « et Hugo aussi », « sans Léa ». Someone in no contact is kept by name (« nouveau contact »); two contacts of the same name are asked, never guessed.
- **A subscription that stops** (`cancellation.drafts.ts`): « j'ai résilié Netflix ». It ends after its next payment, as « Résilier » of its page does; « aujourd'hui » or a day to come changes it. Capi only stops counting on it, the key says so (« Résilier dans Capi »): nobody tells the provider.
- **An operation filed** (`filing.drafts.ts`): « mets Amazon d'hier en loisirs ». The newest one that fits and is not there yet, two others as pills; saved by `POST /transactions/:id/edit`. A split one, a rule (« toujours ») and the whole list stay on their pages.
- **A trip** (`trip.drafts.ts`): « note 120 km pour Léa ». Whose car says who owes it; its cost is the page's (`tripCents`). « Au km » it is one more of a usual trip, in its month, and « Boulot, moi » tells two of the same name apart. A month already shared out is refused, and with a share by per cent trips do not count. Like the page's own, this route has no key: a save cut on its way and sent again can note the trip twice.
- **An investment's value** (`value.drafts.ts`): « mon assurance vie vaut 12 000 € », today or a past day, with the value it replaces. What that day already held (money paid in, note) is sent back with it. An account whose balance comes from its statements, and crypto, are not typed here, nor a PEA or a compte-titres since #1955: « Sa valeur vient de ses titres. », with a link to them.
- **What someone paid** (`debt.drafts.ts`): « Hugo a payé 40 € de courses pour moi », « je dois 20 € à Hugo ». The user's part is all of it, unless « pour nous », « pour nous deux », « la moitié » or a second amount says less. `POST /receivables/debts` takes a `key` since then: sent twice, the debt is noted once.

## The user's own words (#1712)

« La muscu » is « Salle de sport » once the user said so, in every question from then on. Code: `own-words.service.ts`, `own-words.ts`, `reading/own-words.ts`; `GET` / `POST /api/assistant/words`, `DELETE /api/assistant/words/:id`, `GET /api/assistant/shops`; teaching and forgetting are session-only.

- **Said by the user, never guessed.** Under an answer that did not know a word (`read.unknown`), « Dire ce que c'est », or a tap on the word struck through, opens « « La muscu », c'est… », a page of the same panel (`WordPage`): the shops and subscriptions they pay, categories, people, accounts, envelopes.
- **The question is asked again in its place**, and the answer says « ✓ Retenu : « la muscu » · Annuler » at its foot (`Learnt`; the owner's « Dans la réponse », 2026-12-30, over a word on the question and a message of its own).
- **Read before Capi's words**, with any small word before it (« à la muscu », « ma muscu »: `ownKey`), as an account, a category, a shop, a person or an envelope, also in « et » and « sauf ». A word every question says (« la », « argent ») is refused.
- **A word names one thing** (unique index): said again, it takes the new meaning. What it names is archived: the word waits; deleted: the word goes with it.
- **Réglages › Mes mots** (`/settings/words`, `WordsSettings`) lists them, ✕ forgets one, « Annuler » on the toast gives it back.
- **Private**: `assistant_words` keeps the word and what it names, under the user's key, never the question; no log has either (`own-words.log.spec.ts`). In « Télécharger mes données », gone with the account.

## The conversation (#1670)

In the search's panel, opened by the dashboard's field « Demander à Capi » ([`search.md`](search.md)), the same in the three versions. The owner's « En bulles, comme des messages » (2026-12-29), chosen over one big answer and over an answer on the dashboard itself.

- **Two bubbles a question**: the user's on the right, blue; Capi's on the left, white: the mark and the name, one figure, its bar, at most five rows, a few words. A row is `AnswerRow` in both apps, told by `answerRow` of `@capi/shared/answer-row`: an operation keeps one line, a fact or a thing may take two on a small phone. The name of a figure opens its page (›), a row opens what it names, an answer without a figure has one key for its page.
- **One colour an answer** (#1724, the owner's « Une couleur par famille »): the mark, the chart and the gauge are in the colour of what it is about (`NamedThing.color`), and so are its rows that have none of their own, shops and operations; about nothing in particular, blue (`ANSWER_TONE`). A row that names a category, an account or a person keeps its own.
- **What was read shows on the question itself** (#1711, `AskedBubble`): under an answer, the words of the account and of the days stand out in the user's bubble, the ones left out are struck through. Nothing else is added, and nothing shows when there is nothing to say.
  - **Two taps to change one**: the word, then another month or account, on the line over the field. The question is asked again **in place**, its old answer pale until the new one comes, and the bubble says the new words. Only the last question has keys.
  - Which words, and what a tap asks: `@capi/shared/conversation-words`.
- **Before the first question, « La mosaïque »** (the owner, 2026-12-29, who refused a list: « je veux que ça claque »): six posters in full colour, big words and a drawing that moves, one of each kind of answer (a graph, what is left, a price, a curve, a person, the one for Claude); a tap asks. They spring in, then one after the other draws itself again; nothing moves for who asked their device for less motion.
  - The subscriptions' tile shows the user's own, those with a brand's logo first, four at most (`mosaicMarks`).
  - A module switched off takes its tile away and the rows fill up (`mosaicRows`). A computer has three columns, the first tile over two rows, when all six are there.
  - Questions: `ASSISTANT_EXAMPLES` of `@capi/shared/ask-capi`, each understood by the spec. Sizes and shapes: `@capi/shared/ask-mosaic`. Colours: the `poster-*` tokens, kept for these tiles. Drawings: `search/mosaic/` on both sides.
  - **On a phone the keyboard waits for a tap on the field**, or it would cover the tiles; on a computer the field has the focus at once.
- **Over the field**, on one line that slides, once an answer came: what to ask next, then « Plutôt : » what else it may have been. When Capi only offers choices they are in its bubble.
- **It lasts as long as the panel is open**: nothing is kept, on the phone nor on the server. `@capi/shared/conversation` holds its rules for the two apps: one question at a time, what goes with the next one, a question that got no answer asked again in place.
- **« Nouvelle conversation »** (the owner, 2026-12-29): a round key before the field once a conversation has begun, and ⌘K / Ctrl K again on a computer, named under the field; the mosaic comes back, nothing of the conversation left goes with the next question, and an answer still on its way is dropped.
- **A microphone in the field, on a computer** (the owner, 2026-12-29; `speech.ts`, `use-dictation.ts`, `MicKey`): the words are written as they are said, Entrée asks them. **The sound never leaves the computer**: only the browser's own recognition with `processLocally` is used, so the key is drawn where French is understood that way (Chrome on a computer, version 139 on; its voice, about 60 MB, downloads once, at the first tap) and nowhere else. **Only Chrome itself is asked** (its brand, `isChromeOnComputer`): in another browser built on Chromium, asking whether French is ready can close the tab, as it does in the headless one of the tests. Safari, Firefox and Android have none, never a fallback to a server: Safari listens on the Mac when it can and through Apple when it cannot, and tells no page which. There the keyboard's or the computer's dictation writes in the same field.
- **The app's microphone** (#1678; `search/dictation.ts`, `use-dictation.ts`, `MicKey`, `lib/speech.ts`), between the words and the arrow, the clip staying at the field's start. One tap listens, a silence or a second tap ends it, the arrow asks: nothing is asked by itself, as on the web.
  - **On the iPhone only**: the iPhone's own dictation (`expo-speech-recognition`) with `requiresOnDeviceRecognition`; no French on the iPhone, no key. No recording is asked for, so no sound is kept. Only the microphone is asked for: Apple's other question, « reconnaissance vocale », says the sound goes to Apple, and is not needed for what stays on the iPhone.
  - **Only in an installed build**: Expo Go and the browser build have not its native part, and show no key. The package's JavaScript is never imported (it throws there), only its native module asked for.
  - What is said is read whole, over two lines, until the field is tapped to correct it. It is a question, never the name of a page to find.
  - It stops when something is typed, the clip is tapped, a question is asked, the panel closes or the app goes to the background; then the sound is given back (the silent switch heeded, the music resumed). It silences « Écouter » when it opens.
  - Refused, or « Dictée » off in the iPhone: said once per tap, the field stays usable.
  - What both apps share: `@capi/shared/dictation`.
- **On a phone the keyboard goes away once asked**, so the answer is read whole; the newest question comes to the top when its answer is long. On a computer the field keeps the focus.
- Three dots only after 300 ms; « Pas de réponse. », « Réessayer » when none came. A screen reader hears each answer.
- Code: `apps/web/src/components/search/` and `apps/mobile/src/search/`, one name on both sides (`Conversation`, `AskedBubble`, `AnswerBubble`, `AskField`, `AskPills`, `use-conversation`).

## A file (#1676)

The owner's « Dans la conversation » (2027-01-01), over thumbnails laid on the field and over going straight to « Ranger »: the clip at the field's start, where the magnifier was (« Donner un fichier »), makes of a file the user's blue bubble; Capi answers what it is. In the bubble, a small sheet in the mosaic's full colours and its name, a line each, five at most then « et 8 autres » (`givenSheets`, `@capi/shared/given-sheets`): the owner's « Une ligne par fichier » (2027-01-01), over the real pages in a pocket and over big drawn sheets.

- **Where it comes from**: on the website, the browser's own picker, and on a computer a file dropped anywhere while the panel is open (« Déposez vos fichiers »; never while a page stands in the conversation's place). In the app, three pills over the field: « Fichier », « Photos », « Caméra ». Several at once.
- **What Capi says of one** (`givenAnswer`, `@capi/shared/given-files`): its place's icon, what it is, one figure (« 24 opérations », « 428,00 € »), when and which account, and one key, « Ranger ». Of several: a row each, and « Ranger les 3 ».
- **« Ranger » goes where a file shared to Capi goes**: [« Documents importés », then « Ranger »](imports.md#documents-importés-then-ranger-1647) ([app](mobile/filing.md)), what Capi recognised chosen already and not read twice (`addedOf` on the web, `carrySeen` in the app). On the website a CSV alone opens its preview, as on Relevés. **The preview is never skipped**, and nothing is imported nor kept before « Terminer ».
- **The same limits and the same refusals**: the file goes only to `POST /api/imports/identify` (session only, writes nothing, 10 a minute) and the readers « Ranger » asks; no request of the assistant carries it. Too large, or locked by a password: said on its row, no key. A photo is never sent to be read: it can only be a receipt.
- **What Capi cannot read** has a bubble of its own (`handOverFiles`): three steps, « Ouvrir Claude », « Y ajouter ce fichier », « Envoyer », as in [the hand-over](#the-hand-over-to-claude-1673). **Capi sends the file to nobody**, and the words it types there name neither the file nor what is in it. « Le garder dans Capi » files a PDF in the vault all the same. « Assistant IA » off: « Capi ne sait pas le lire », no assistant named.
- **Nothing is kept of it**: the files go with the conversation. In the app the picker's copies that « Ranger » did not take are erased from the phone when the panel closes or another conversation starts.
- Code: `FilePile` (the user's bubble), `FilesAnswer`, `GiveKey` / `GiveKeys`; the turn's `given` in `@capi/shared/conversation`.

## Read aloud (#1677)

« Écouter », a round key beside each answer (the owner's « À côté de la bulle », 2027-01-01, over a word at the bubble's foot and a key beside the figure), above a tester's thumb. Solid with a square while it reads; a second tap stops it.

- **The device's own voice, on the device only.** The words hold amounts: a voice that sends them to its maker is never used (`frenchVoice`: `localService` on the web, so not Chrome's « Google français »; not Android's `-network` voices). No French voice of its own: no key and no setting. Nothing is added to the server.
- **Made for the ear** (`spokenAnswer` of `@capi/shared/spoken-answer`): the name, the figure and what it is, the gauge, at most three rows then « Et 2 autres ». The operations under a figure are not read. What the answer leaves out is said.
- **`forTheEar`** (`@capi/shared/for-the-ear`) writes amounts in words (« cent vingt euros cinquante »), months whole, « 1er » as « premier », no quote nor unit a voice would spell.
- **« Mode discret »**: « montant masqué » for the figure, the rows without theirs; hiding the amounts stops the voice.
- **It stops** when the panel closes, another question is asked, the conversation starts over, the microphone opens, or the app goes to the background.
- **« Lire les réponses à voix haute »** (Compte, under the theme), off by default: each new answer is read as it comes. Kept by this browser or this phone, forgotten on sign-out. In the app it waits while VoiceOver is on, which says the answers already.
- **An iPhone on silent says nothing**, and no app can know it: « Pas de son ? Mode silencieux », once per phone, at the first listen.
- Code: `answerReader` of `@capi/shared/answer-reader` (one at a time, when it stops), then in each app `lib/voice.ts`, `search/use-reader.ts`, `ListenKey`, `ReadAloudSetting` (web), `ReadAloudSection` (app, `expo-speech`).

**As dictation writes** (`exam/cases/dictated.ts`): no punctuation, short numbers in words. « Plus de cinquante euros » and « entre vingt et cinquante euros » are ranges, « le vingt-trois décembre » a day.

## A figure over months (#1674)

`answers/over-months.ts`. « Mes courses sur 6 mois », « mon patrimoine en graphe », « évolution de mon épargne »: the same answer with a `chart`, one amount a month.

- **Drawn** from three months said, without being asked for a graph, up to 24 (more, the figure alone); a graph asked for one month or none draws the six that end there. The months are in what the answer was about, so « et en restaurants ? » draws them again.
- **`bars`** for what a month adds (spending, income, savings: `TransactionsService.summary`, month by month, so they add up to the figure over them), **`curve`** for what is there (net worth, an account, investments, crypto: the dashboard's own history, today for the last point).
- A month whose statements are not all there is pale (`partial`), one without any has no bar (`null`, « pas de relevé »). A month that takes more than it brings goes under the line.
- **Touched, a month takes the figure's place** (`AnswerFigure`), as on the dashboard. The bars are `TouchBars`, one name in both apps, the curve is the pages' `TouchCurve`; their geometry is `@capi/shared/bars`.
- No rows nor gauge under a chart, one thing a bubble; except when all there is on a thing was asked (#1809).

## The hand-over to Claude (#1673)

For what Capi cannot do: a request of the `claude` kind (advice, a plan, a letter), or « Demander à Claude », the last of the choices when it is not sure. Offered only while « Assistant IA » is on.

- **One key**, « Ouvrir Claude ↗ »: the user's own Claude opens with the question typed and « Regarde dans Capi. » after it (`ownAskText`, `@capi/shared/ask-phrases`). **The user sends it**: Capi sends nothing, before the tap nor after, and puts no figure in it.
- **Another assistant** opens when it is the one connected and it takes a question in a link (`ownAskLink`): Claude first, then ChatGPT.
- **None connected**: « Brancher Claude › » goes to Assistants, which has the steps ([`mcp.md`](mcp.md)).
- **Never the owner's key, nor any AI key, in Capi** (his rule, 2026-12-18).

## The requests

`intents.ts` lists the 42 requests, what the assistant does with each (answer, prepare an entry, open a page, hand over to Claude, talk) and the module each belongs to. A module switched off hides its answers, it changes no figure ([`modules.md`](modules.md)).

To add one: its line in `INTENTS`, at least ten example phrases, at least two exam phrases. The spec refuses less.

## The exam

`pnpm --filter @capi/api assistant:exam` prints the scores and each mistake; the specs keep the floors.

- **The use cases** (`exam/cases/`, 739): what each question must be read as, whole: the request, the account, the days, what is asked of the figure, the words left out (`left-out.ts`). The reading was written with them, so all must pass (`whole.spec.ts`). A question answered wrong is added there, with what it should have been; a tester sends theirs with « Ça répond à côté » ([`feedback.md`](feedback.md#a-wrong-answer-of-the-assistant-1715)).
- **In other words** (`cases/fresh.ts`, 101): written once the reading was finished. **76 were right the first time, 34 with the reading before it**; 100 since. To measure again, write new ones and score them before any change: these are no measure any more.
- **The example phrases alone** (230, `exam/phrases`): 72 % the first time, 89 % among the choices, 2 % sure and wrong. Read whole, 97 % (80 % before #1887).
- **Nobody's questions yet** (#1887, 2026-12-31), only the request marked, each set before anything was changed for it:

  | New questions                                      | Before | After |
  | -------------------------------------------------- | ------ | ----- |
  | 138 written before the repairs (`cases/unseen.ts`) | 78 %   | 89 %  |
  | 109 written once they were over (`cases/later.ts`) | 87 %   | 89 %  |

  So **about 9 new questions in 10 are read right**, and the last ones are won one turn of phrase at a time: 11 points on the first set, 2 on the second. All were written by Claude: what testers send says more. The 209 questions of #1669 went from 76 % to all but one, which is no measure: they were the lesson (`cases/turns.ts`).

A right reading is not yet a right answer: before a release, put the questions to a running API with the demo data and read what it says.

### No engine (#1669)

A small sentence model beside the API was to do the comparing in place of the words. Measured again once the whole sentence was read (EmbeddingGemma 300M, 2026-12-31), the owner chose to go without:

| The request is right        | Words | Engine | Engine over the rules |
| --------------------------- | ----- | ------ | --------------------- |
| 209 new questions           | 76 %  | 79 %   | 83 %                  |
| The exam's phrases          | 80 %  | 83 %   | 86 %                  |
| The use cases, one question | 100 % | 100 %  | 99 %                  |

The rules decide 8 questions in 10 before anything is compared, so it had little left to say, for 0.9 GB of memory at all times on a server of 8. Most misses are a rule that speaks too soon: repaired in `reading/`, for nothing.
