# Phone app: Bilans, Répartition

Part of the phone app's doc: [index](../mobile-app.md).

## Bilans, Répartition (#1344)

`/month-review`, `/year-review`, `/money-flow` and `/money-flow/<block>` (`(menu)/`, parts in `src/review/`, `src/flow/`). They read what the web pages read and compute nothing: every word and every difference is a rule shared with the web (`@capi/shared/month-review`, `year-review`, `money-flow`, `money-flow-layout`).

- **Bilan du mois** (`/month-review?month=`, the month before this one without it; [the rules](../month-close.md)): the month under the title (its picker has « Toute l’année » while the year's page is on), money in and out as two bars with what the gap leaves (`GapBars`), the budget, « À régler » (only the steps left, `Fixes`; « Tout est en ordre » without one), the five largest categories, each with the › of a row that opens (« Voir › » opens the report), « Répartition » on a pale disc, the shared budgets, the note (saved by itself a second after the last key, `month-note.ts`) and, last on the page, « Clôturer » or « Rouvrir » (`CloseKey`; with steps left the iPhone asks first). A closed month shows its frozen report, and « Modifié depuis la clôture » when something moved.
- **`/rapport?month=`**, a half panel: every figure of the report; `&on=changes` shows only what moved since the close. **`/a-regler?month=&fix=`**, a half panel: one step (statements, operations to review, subscriptions with « Vu », investments to update, « Cohérence des chiffres »), whose rows lead to the page that fixes it; the panel closes first.
- **Bilan de l'année** (`/year-review?year=`): the year under the title (the same picker), the two bars, the twelve months as rings (a ring opens its month), the categories that cost the most, the one that grew the most, then the net worth, the subscriptions and the envelopes as tiles. « Bilans » in the Menu opens the month, or the year while the month close is off.
- **No Prévision** (#1551): the page and its `/reglages-prevision` panel are gone, like on the web; the end of the month is asked to the assistant ([the forecast](../months-and-dashboard.md#end-of-month-forecast)).
- **Répartition** (`/money-flow?month=`, opened from the month's review): the money in as the big figure, then the flow drawn upright (`FlowDiagram`, the geometry of `money-flow-layout`): what came in as bars on the left, ribbons, one card per block as tall as its share and never under a touch target. A card opens **`/money-flow/<block>`**, a page: its total and a row per category, filled as far as its share of the biggest.
- **Not in the app** (#1344 closes with them listed): the report as a CSV file; the flow as a PNG to share (the app draws the flow itself).
