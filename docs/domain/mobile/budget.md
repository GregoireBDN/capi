# Phone app: Budget

Part of the phone app's doc: [index](../mobile-app.md).

## Budget (#1336)

`(onglets)/budget.tsx`, parts in `src/budget/`. It reads what the web page reads (`/api/budgets`, its history, the fixed charges, the envelopes' month) and computes nothing: every figure and every sentence is a rule of `@capi/shared/budget` and `@capi/shared/budget-plan`, the web page's own.

- **The page**, in the web's order: the big figure and its bar (`Summary`, `TalkBar`), « Dépenses prévues » (`Lines`, the envelopes' lines), « Fixes », « Revenus prévus » and « À épargner », « Hors budget » in one row. The month is kept for the session (`budget/month.ts`), never past the current one. The app has no « ⋮ »: « Proposer les objectifs » and « Proposer les revenus » are quiet keys under the last block.
- **One panel for a plan**, `/prevoir` (`budget/open.ts` builds its address): a budget opens on its months and its three actions (`LinePage`), then its form (`PlanForm`: the category's money card, « Comme d’habitude » and the bar of what is spent, [as on the web](../budgets.md)), then the month it starts; a new one starts on its category. They are pages of the same panel (`PanelPages`), one draft (`use-plan.ts`), one save.
- **`/proposer`** (the owner's « Avant puis après », 2026-12-24) lists the prepared targets or incomes as rows to tick, each with the amount in effect in grey, an arrow and the proposed one in bold: no bar, no detail, nothing to type (an amount is adjusted on its line afterwards); it saves the ticked ones. **`/hors-budget`** (« Liste simple », same day) shows what was spent outside any budget as a big figure, then rows in whole euros that all look alike; a row opens Opérations filtered, and one key « Fixer un objectif » under the list replaces the panel by `/prevoir` on the choice of a category.
- **A small phone** (360 points wide or less, `NARROW`) drops what does not fit: the target beside what is left, the day of an income, the discs of the panels' lists, the word of « + Ajouter ».
