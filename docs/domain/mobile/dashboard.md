# Phone app: Dashboard

Part of the phone app's doc: [index](../mobile-app.md).

## Dashboard (#1333)

The home screen draws the layout saved by « Personnaliser », the same one as the web app (`/api/dashboard/layout`): a block set on one shows on the other.

- **Blocks** (`src/home/`): Budgets suivis (with the shared budgets), Le mois, Prélèvements, Soldes, Patrimoine, Argent dû, Enveloppes, Placements. Each reads the endpoint its page uses; what it shows of it is a rule of `@capi/shared/dashboard`, shared with the web. A block's title leads to its page (« Voir › »), a row to its account, person or envelope.
- **« Demander à Capi »** (#1670, `search/AskField`): the field under the header, above the blocks, opens the search and the assistant ([`search.md`](../search.md), [`assistant.md`](../assistant.md)); the header has no magnifier here. Once the field has slid under the folded header, the header draws it small in place of its title (#1869, the owner's « Le champ monte dans l'en-tête », 2026-12-31): `useHeadField` on the page's, `PageHeader`'s `field` for the small one, and no big figure goes in this header.
- **« Personnaliser »** (`/personnaliser`, the quiet key under the last block): one half panel, one draft, « Enregistrer » saves it whole. A block's settings are the panel's second page (`PanelPages`). A row is moved by holding its grip (`SortList`); VoiceOver moves it by swiping up or down on the grip.
- **The key of what the banks brought** (#1831, `bank/SyncKey`, drawn by `SyncKeyFace`; it was « Importer », #1502): the web's own, with the same rules ([bank connections](../bank-connections.md#the-screens-1314)). The first opening of the day, or the first return to Capi, reads every bank and the wallets by itself: pale « Lecture… », then blue with the number of new operations, which opens what came back ([Relevés](statements.md#relevés-1343)), or pale « À jour ». The time of that read is kept on the phone (`lib/device.ts`), nothing else. It lives in `src/bank/`, not `home/`: `accounts` imports `home`.
- **« À faire »** (`/todo`): Menu shows its row and its count only while something waits. Each line's words come from `@capi/shared/todos`. The documents shared with Capi and not filed yet come first ([`filing.md`](filing.md)).
