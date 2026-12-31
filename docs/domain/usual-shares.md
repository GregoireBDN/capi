# Usual share (« Partage habituel », #1879)

« On fait 50-50 ou 60-40 » is a **setting**, never a budget: a person's usual part, the categories always shared with them, and a subscription shared on its own. The owner's words, 2026-12-31: « pour les courses, ce serait cool de pouvoir faire 60-40 sur toutes les dépenses de courses », « c'est des réglages et c'est pas dans la partie budget ». Part of « Remboursements » ([money owed](money-owed.md)): off with its module.

## The rule

- **A shared category shares everything filed in it**: each expense and each followed subscription, from the month it is shared from, with no request to make.
- **Who decides, in this order**: a share set by hand on the expense, « Juste pour moi » on it, its subscription's own share (or « Juste pour moi » on the subscription), then its category.
- **A part changed counts for the expenses to come**: a share already made keeps its amount, so nothing owed moves by itself. Stopping (« Ne plus partager ») keeps the shares already made.
- **What it never shares**: a refund (money in), a transfer, an expense a contact paid, a category that fills a fuel pot (it is split there already), an expense with a repayment or a share on it already.
- Parts are basis points, theirs (4000 = 40 %), by 5 % on the screens; several people can share one category, never more than the whole.

## Data and API

- `contacts.usual_share_bps` (default 5000), `category_shares` (`category_id`, `contact_id`, `bps`, null: their usual part, which it then follows; `starts_on`, a first of month), `transactions.sharing_by_hand` (the owner decided for this expense), `recurring_items.just_for_me`, and `receivables.origin = 'category'` with its `category_share_id`. The database keeps every rule (migration 0149): an expense category only, no fuel pot, nobody archived, parts within the whole (deferred), a share of the person the category is shared with; an expense filed elsewhere loses its category's share in the same statement unless something was repaid or let go on it; a category that is no expense any more, or a person archived, stops sharing.
- **`applyCategoryShares`** (`owed/category-shares.ts`) writes the missing receivables, idempotent, at the end of every path that files an expense: an import, a detection run, a rule, an edit, a manual entry, the nightly expected charges. It only adds; `releaseCategoryShares` takes back what an edit makes wrong.
- `GET /api/category-shares`, `PUT /api/category-shares/:categoryId` (everyone it is shared with; an empty list stops it), `usualShareBps` on a contact, `justForMe` on a transaction, a manual entry and a recurring item, `categoryParts` on a recurring item (who its category shares it with). A recurring share takes `bps` or `amountCents`.
- An expected repayment (« Attendus ») and the forecast read a subscription's **own** share only, not its category's.

## Screens

The rules both apps read are in `@capi/shared`: `usual-share`, `category-sharing` (who decides), `edit-sharing` (an expense being edited), `charge-part` and `recurring-share` (a subscription).

- **Contacts › « Partage 60-40 › »** opens the person's page, `/settings/contacts/:id` in both (`components/usual-share/`, `usual-share/` in the app): their part as the big figure between − and +, kept as it is tapped, over the bar « Toi 60 % | Camille 40 % »; « Toujours partagé », a row per category with its split, « + Ajouter »; « Abonnements », those shared with them on their own, a tap opens their « Partager ». A page of settings: never an amount.
- **A category** opens a money card (`CategoryShareSheet`, `/partage` in the app): their part, the bar, « Dès la prochaine dépense », « Enregistrer », « Ne plus partager » in red.
- **An expense of a shared category**, added or edited: a card with the bar in euros and the switch « Juste pour moi » (`CategorySharingCard`), then « Partager autrement › » in place of « Partager ».
- **A subscription's « Partager »**: a person, then « Pourcentage » (their usual part first) or « Montant » over the bar of one charge. In a shared category, its bar and « Juste pour moi » come first; « Ne plus partager » is then « Juste pour moi ».
