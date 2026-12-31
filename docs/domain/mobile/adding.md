# Phone app: Adding by hand

Part of the phone app's doc: [index](../mobile-app.md).

## Adding by hand (#1334)

The « + » opens `/ajouter`, the web panel's three steps as `PanelPages`: the amount with its category, the day with its account, the rest. Everything it knows is one `Draft` (`add/draft.ts`), read with the server's lists by the pure `readEntry` (`add/entry.ts`): what each step still lacks, the card's cap, my part. `add/save.ts` writes it with the calls the web panel makes.

- **Kinds**: the switch over the amount (« Dépense », « Argent reçu », « Virement »); none when the panel is opened on a category. An expense and a transfer have eight shortcuts, the rest behind « Toutes les catégories », a full deep blue key over the steps, the list fading behind both (`DockFade`); money received shows its usual labels, then every category under « Revenus » and « Remboursement de… », and the one tapped says which it is (`AmountCategories`, #1834). An expense needs a category; an income may be « Sans catégorie » once that is tapped, with a label; a transfer needs « Vers » and writes both sides when the other account holds transactions.
- **Screens inside the panel** (« Qui a payé ? », « Ma part », « Partager ») are a `Detour`: they replace the steps and go back with « ‹ » or « Valider », never a second panel. « Ma part » opens once the payer is picked, or, with no amount typed yet, from the options; it is a money card with the bill cut into a slice per person, then « On était combien ? », numbers to touch (`MyPart`, `HowMany`, #1691, [the rule](../three-versions.md#money-panels-1631)). « Partager » is the same `ShareFields` as an operation's (`operations/SharePage.tsx`). In a category always shared (#1879), the last step opens with the bar of who pays what and « Juste pour moi » ([usual share](../usual-shares.md)), and the toast says « avec Camille ».
- **The receipt** (`add/receipt.ts`) is a photo taken, a photo chosen or a file, 10 MB at most, sent to the vault once the operation exists. A receipt that cannot be filed never undoes the operation: a toast says so.
- **The draft is kept on the phone** (`add/kept-draft.ts`, Keychain) while the panel is open, so an app closed in the middle finds it again (« Brouillon repris · Effacer »). Saving or « Abandonner » forgets it; the receipt is never kept.
- **« À confirmer »** (`/to-confirm`, also asked one by one on « À faire », then the `/confirmer` panel): a payment noted on the phone gets its category, « Toujours » for a rule, the account of a card seen for the first time, or is deleted.
- The capture key (« Clé de capture ») is made in [Assistants](settings.md#assistants-1347). Adding needs the network (#1624): with no answer the panel says so and stays open, and ✓ again writes the entry once.
- **« Quelqu’un a payé pour moi »** from « Remboursements » is this panel: `paidBy=other` opens it on « Qui a payé ? », `payerId` and `payerName` on that person.
