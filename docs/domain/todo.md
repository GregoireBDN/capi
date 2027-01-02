# « À faire »

What waits for the owner, one task at a time (#949, step by step since #1868). Its own screen, `/todo`, never on the dashboard, which stays calm. The Menu tab (phone) and the sidebar (computer) carry the count.

## The list

`GET /api/dashboard/todos` (`apps/api/src/dashboard/todos/todos.ts`, `buildTodos`), the one the MCP's `todo_list` and the [reminders](notifications.md#reminders-from-à-faire-724) read. In the order things are done, not of urgency (#1868): balances of « Solde seul » accounts, a bank consent to renew, the statement (bank data more than `BANK_STALE_AFTER_DAYS`, 7, days old or missing), the operations to file, the payments captured on the phone, the repayments found, the prepaid renewals, the subscriptions found, the investment values, and last the month to close, then the budget to prepare: closing is only right once the rest is done.

- **A captured payment is asked once**: one that is also in the review queue counts under « Paiements notés », not under « Opérations à classer ».
- The documents left in « Ranger » and « La suite » ([imports](imports.md)) come first; they are known by the device only.
- A switched-off module's to-dos are not listed ([modules](modules.md#à-faire)).

## Done on the spot

The owner's choice (2026-12-31, « fait sur place »): a white card per task that does the thing, never a list that only leads to pages.

| Task                              | On the card                                                            |
| --------------------------------- | ---------------------------------------------------------------------- |
| Mes soldes, Mes placements        | The amount is typed, « Enregistrer »                                   |
| Relevé de la banque               | « Choisir le relevé » (on a computer a file can be dropped), the guide |
| Opérations à classer              | The three likeliest categories, and « Autre » for all of them          |
| Paiements notés                   | The same; a card seen for the first time is asked its account          |
| Remboursement trouvé              | « C’est remboursé », undone from its toast                             |
| Renouveler … ?, Abonnement trouvé | « Garder » / « Résilier », « Oui » / « Non »                           |
| Dividende trouvé (#1658)          | « Reçu » opens its panel filled in, « Pas reçu »                       |
| Renouveler (a bank)               | Off to the bank's page                                                 |
| Clôturer novembre, Budget         | What the month left; the page opens, since it says what is missing     |

- **The three categories** (`categoryChoices`): the one it has, the merchant's habit, then the most used. A tap files it at once, « Annuler » in the toast.
- The name of an operation, a payment or a subscription opens its whole panel: « Toujours », the bin and the rest stay there.
- **One colour**: everything in the primary blue, except the categories' round icons, which keep their own (the owner, 2026-12-31).

## Moving between tasks

- **Phone, web and app** (`PhoneTasks`, `todos/Steps`): a row of round icons, one per task, over one card. The one in front is bigger and solid blue, a task done has a ✓, any other is a tap or a swipe away. No « Suivant », no number.
- A task done shows the next one by itself. « Plus tard » passes the thing shown (an operation, an account), and the task itself after its last one.
- **Computer** (`DeskTasks`): one numbered path from top to bottom, every task on it. The one in front is open on its card, the others are a row each (the name, how many), a click away; a task done keeps its place, ticked. The first layout, every card open in two columns, was dropped: « on sait pas c'est quoi l'ordre » (the owner, 2026-12-31).
- Nothing left: « Tout est à jour »; only things put off: « Fini pour aujourd’hui », with them a tap away.
- What was passed is kept in the app's memory for the day (`TodoRun`), never on the server nor on the device; it is forgotten at the sign-out.
- The ‹ on the title's icon leads back to Menu.

## Where it lives

- Shared rules: `@capi/shared/todos` (names), `todo-run` (which task shows), `category-choices`, `repayment-found`.
- Web: `apps/web/src/components/todos/`, one file per card in `tasks/`. App: `apps/mobile/src/todos/`, the same files.
- A new kind of to-do: its place in `buildTodos`, its name in `todoStep`, its card in both `tasks-of.tsx` (both stop compiling without it).
