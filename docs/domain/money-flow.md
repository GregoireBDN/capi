# Où va l'argent (#998)

A month's money from where it came to where it went, as a proportional flow: the owner's « B · Cartes » (2026-12-11), redrawn like Finary on 2026-12-12 (« B · Comme Finary »: the cards felt heavy). Reached from Bilans (a row under the top categories), `/money-flow?month=`, one page per card at `/money-flow/$block`.

## In short

- **Sources**, top to bottom: `income` (every income line merged, never one flow per income: the owner found stacked flows confusing), `reserves` (money taken back from savings or investments that month, pink) and `balance` (what went out beyond both, taken from the accounts themselves, orange `--chart-expense`). « Reste » is green like the income: no grey in the flow (owner, 2026-12-12).
- **Blocks**: `fixed` (Charges fixes), `subscriptions` (Abonnements), `saved` (Mis de côté), `everyday` (Au quotidien), `left` (Reste). Sources and blocks always add up to the same total (`apps/api/src/money-flow/flow.ts`).
- **An expense's block** is the section of the confirmed recurring debit following it (its prepaid item, the item of its expected charge, a row joined by hand, else account + `seriesMerchantKey`): `is_subscription` → Abonnements, `is_fixed_cost` → Charges fixes, else Au quotidien. Without an item, its category's default: `subscriptions` → Abonnements, `FIXED_COST_CATEGORY_SLUGS` → Charges fixes.
- Lines come from `transaction_lines` (the owner's part, splits in their categories) on the user's accounts; transfers between them are never income or expense; one-offs count. What is set aside is « Mis de côté » as `SavingsService` counts it, net per kind (Épargne, Placements): a kind taken back is a source, never a negative block. Envelopes are never read (ADR 0008).
- A refund larger than its category's spending leaves the category out.
- Nothing is compared. The page and a block's page have the head of « Bilan » (the owner, 2026-12-18): titled « Répartition » (one line beside ‹ ›, the owner's « B »; the Bilan's row says the same), the icon on a blue tile with the small white ‹ on its corner, the tile going back (`PageHeader` `back` + `<PageTile back />`, the one `TileBackBadge`: to Bilan, or to Répartition from a block), the month in blue under the title, ‹ › at the end; no month bar.

## Screen

- E since #1094 (the owner's choices of 2026-12-18: the flow is unreadable at a phone's width): « Revenus » as the page's big figure, « + X € pris sur le compte / en réserve » under it; then the whole flow, drawn landscape (the three columns, `FlowChart` `wide`) and shrunk into a white card (`FlowPreview`); « Voir l’image » (or a tap on the card) makes a PNG of it and shows it full screen, turned a quarter left on a phone held upright so it reads from the bottom left once the phone is turned; « Télécharger » shares the PNG (the phone's sheet) or downloads it. The PNG is drawn in the browser on a canvas from the same layout (`flowImage.ts`), made each time, never stored, shown as a `data:` URL (the CSP's `img-src`). Under it one card per block (its share, its amount) opening the block's page.
- The flow: thin bars, pale ribbons, a white pill « Nom · montant » on each node; the sources' pills are read first (bold, larger), placed in their span away from the other pills (`labelY`). Targets keep a touch-high slot (never under 52px) and ribbons fill them top-down so none cross (`components/money-flow/layout.ts`).
- A block's pill ends with a › in its colour and opens the block's own page, its tile going back, never a sheet (the owner's ask): the block flowing to its categories, same drawing.
- From 1024px, a third column shows every block's categories (`layoutDeep`), like Finary; on the phone they are on the block's page.
- Month bar, title and page on one surface, like every page.
