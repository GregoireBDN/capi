# Phone app: Dashboard

Part of the phone app's doc: [index](../mobile-app.md).

## Dashboard (#1333)

The home screen draws the layout saved by « Personnaliser », the same one as the web app (`/api/dashboard/layout`): a block set on one shows on the other.

- **Blocks** (`src/home/`): Budgets suivis (with the shared budgets), Le mois, Prélèvements, Soldes, Patrimoine, Argent dû, Enveloppes, Placements. Each reads the endpoint its page uses; what it shows of it is a rule of `@capi/shared/dashboard`, shared with the web. A block's title leads to its page (« Voir › »), a row to its account, person or envelope.
- **« Personnaliser »** (`/personnaliser`, the quiet key under the last block): one half panel, one draft, « Enregistrer » saves it whole. A block's settings are the panel's second page (`PanelPages`). A row is moved by holding its grip (`SortList`); VoiceOver moves it by swiping up or down on the grip.
- **« Importer »** (#1502, `bank/SyncKey`, the owner's « Grande pastille bleue » of the web): one wide blue key above the blocks while a bank is connected, with the last import's day inside. It reads every bank and the wallets, fills while it reads (« 1 / 3 »), then opens what came back ([Relevés](statements.md#relevés-1343)). It hides for one hour after a good read (a time kept on the phone, `lib/device.ts`, nothing else). It lives in `src/bank/`, not `home/`: `accounts` imports `home`.
- **« À faire »** (`/todo`): Menu shows its row and its count only while something waits. Each line's words come from `@capi/shared/todos`.
- **Not in the app yet**: the pages the blocks lead to, which say « Bientôt dans l’app » until their ticket.
