# Phone app: Dashboard

Part of the phone app's doc: [index](../mobile-app.md).

## Dashboard (#1333)

The home screen draws the layout saved by « Personnaliser », the same one as the web app (`/api/dashboard/layout`): a block set on one shows on the other.

- **Blocks** (`src/home/`): Budgets suivis, Le mois, Prélèvements, Soldes, Patrimoine, Argent dû, Enveloppes, Placements. Each reads the endpoint its page uses; what it shows of it is a rule of `@capi/shared/dashboard`, shared with the web. A block's title leads to its page (« Voir › »), a row to its account, person or envelope. « Budgets suivis » with no budget at all offers « Ajouter un budget », the `/prevoir` panel with « Suivre » ticked.
- **« Demander à Capi »** (#1670, `search/AskField`): the field under the header, above the blocks, opens the search and the assistant ([`search.md`](../search.md), [`assistant.md`](../assistant.md)). As it passes under the folded header it narrows with the finger, and is the header's magnifier (`Screen`'s `field`, `nav/FlyingField.tsx`; the owner, 2026-12-31, #1869, then 2027-01-01, « Elle suit ton doigt », #1931; the way is `@capi/shared/field-flight`, the web's too). The line then always says « Tableau de bord » and the weekday, never a figure.
- **« Personnaliser »** (`/personnaliser`, the key at the page's end): one half panel, one draft, « Enregistrer » saves it whole. A block's settings are the panel's second page (`PanelPages`). A row is moved by holding its grip (`SortList`); VoiceOver moves it by swiping up or down on the grip.
- **The key of what the banks brought** (#1831, `bank/SyncKey`, drawn by `SyncKeyFace`; it was « Importer », #1502): the web's own, with the same rules ([bank connections](../bank-connections.md#the-screens-1314)). The first opening of the day, or the first return to Capi, reads every bank and the wallets by itself: pale « Lecture… », then blue with the number of new operations, which opens what came back ([Relevés](statements.md#relevés-1343)), or pale « À jour ». The time of that read is kept on the phone (`lib/device.ts`), nothing else. It lives in `src/bank/`, not `home/`: `accounts` imports `home`.
- **« À faire »** (`/todo`): Menu shows its row and its count only while something waits. One task at a time on its white card, done on the spot, under the row of their icons (`src/todos/`, #1868): [À faire](../todo.md). A page with a field (`Screen typed`) leaves room for the keyboard, and `useInSight` brings « Enregistrer » above it. The documents shared with Capi and not filed yet come first ([`filing.md`](filing.md)).
