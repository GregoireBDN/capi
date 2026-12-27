# Phone app: Opérations

Part of the phone app's doc: [index](../mobile-app.md).

## Opérations (#1335)

`(onglets)/transactions.tsx`, parts in `src/operations/`. It reads what the web page reads (`/api/transactions`, its sum, the coverage) and computes nothing itself.

- **The search** (month, text, filters, sort, « À revoir ») is `TransactionsSearch` of `@capi/shared/transaction-search`, kept in `operations/search.ts` for the session, so the filters panel and the list share it. The web's own addresses open it filtered (`/transactions?review=true`).
- **Filters** are the `/filtres` half panel; a list to choose from is a second page of the same panel.
- **An operation** is the `/operation?id=…` panel. It keeps one draft and saves it at once with `POST /api/transactions/:id/edit`, built by `fieldChanges` of `@capi/shared/transaction-edit` like the web editor. « Classer » opens it on its categories (`on=category`) and saves on the tap.
- **Its options** (`OptionPages`, `SplitPage`, `SharePage`) change the same draft, `EditDraft` of `@capi/shared/transaction-draft`, saved by `editBody`: a transfer's other account, who shares it, its split (a part's category is the panel's third page). The toast's « Annuler » sends `undoBody`.
- **A swipe to the left** on a row (`SwipeRow`, the owner's choice: one gesture, one way) validates it, opens its categories when it has none, or puts a validated row back « À revoir ». VoiceOver gets it as the row's action.
- **More** (`MorePages`): « Suivre comme abonnement » and « Payé d'avance » (`FollowChoice` of `@capi/shared/subscription-follow`), the envelope that pays it, and a joined receipt, read in Documents (« Voir le reçu » leaves the panel for `/documents/<id>`, behind the lock) or taken off here.
- **A rule from a correction** (`rule-offer.ts`, `RuleOfferCard`): after a save that changed the category, the list offers the rule the API suggests; the card opens the rule's panel (`/regle?offer=1`, [Règles](categories.md#catégories-règles-1346)) filled with it; creating it applies it, and the toast's « Annuler » removes it.
- **Money owed on an operation** (#1338): « On me rembourse » / « Je rembourse », named by the way the money goes and shown only when something is open that way, is a page of the same panel (`settle/RepaymentPage`, its row `settle/RepaymentRows`, passed to the options by `app/operation.tsx`: `operations/` never imports `settle/`). A card per person, the one whose bank words match the label open on their lines with the suggestion ticked; a ticked line's amount can be typed to pay a part of it; what the transfer repays already is on top with « Retirer ». The key « Marquer 45 € remboursés » changes the draft only, saved by « Enregistrer » (#435). The rules are the web's (`@capi/shared/repayment-form`). « Je dois à Camille », on an expense paid for him, opens the person's page.
- **Left to their own screens**: a fuel fill's car and odometer are rows of the panel ([Voitures](cars-salary.md#voitures-1345)); a receipt is read in Documents. Several rows at once is not built: the swipe does its work one row at a time.
