# Où va l'argent (#998)

A month's money from where it came to where it went, as a proportional flow: the owner's « B · Cartes » (2026-12-11). Reached from Bilans (a row under the top categories), `/money-flow?month=`, one page per card at `/money-flow/$block`.

## In short

- **Sources**, top to bottom: `income` (every income line merged, never one flow per income: the owner found stacked flows confusing), `reserves` (money taken back from savings or investments that month, pink) and `balance` (what went out beyond both, taken from the accounts themselves).
- **Blocks**: `fixed` (Charges fixes), `subscriptions` (Abonnements), `saved` (Mis de côté), `everyday` (Au quotidien), `left` (Reste). Sources and blocks always add up to the same total (`apps/api/src/money-flow/flow.ts`).
- **An expense's block** is the section of the confirmed recurring debit following it (its prepaid item, the item of its expected charge, a row joined by hand, else account + `seriesMerchantKey`): `is_subscription` → Abonnements, `is_fixed_cost` → Charges fixes, else Au quotidien. Without an item, its category's default: `subscriptions` → Abonnements, `FIXED_COST_CATEGORY_SLUGS` → Charges fixes.
- Lines come from `transaction_lines` (the owner's part, splits in their categories) on the user's accounts; transfers between them are never income or expense; one-offs count. What is set aside is « Mis de côté » as `SavingsService` counts it, net per kind (Épargne, Placements): a kind taken back is a source, never a negative block. Envelopes are never read (ADR 0008).
- A refund larger than its category's spending leaves the category out.
- The month bar states a partial month; nothing is compared.

## Screen

- Two figures (Rentré, then Pris en réserve, Mis de côté or Reste), then the flow: sources on the left, one card per block as tall as its share (never under 52px), ribbons filling the cards top-down so none cross (`components/money-flow/layout.ts`). A card is a disc with its initial (the Abonnements « Pastilles » colours), its name and amount.
- A tap opens the block's own page, with the round « ‹ » back before its title, never a sheet (the owner's ask): the block flowing to its categories.
- Month bar, title and page on one surface, like every page.
