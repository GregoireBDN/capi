# Search everything (#1570)

Part of the domain docs ([index](README.md)). The domain rules, workflow conventions and architecture of [`CLAUDE.md`](../../CLAUDE.md) apply here too.

One field that finds anything in Capi by a few letters and opens it, and answers a question once sent ([the assistant](assistant.md), #1670), in the three versions ([`three-versions.md`](three-versions.md)). Asked for once Capi had more than thirty pages, most of them behind « Menu ».

## In short

- **What it finds**, in this order: pages and settings, accounts, subscriptions and fixed costs, people, envelopes, categories, then operations. Nothing new is stored and no figure is computed: it reads what the pages already load, and the operations come from the transaction search of `GET /api/transactions` (`q`), so labels stay under the user's key (#747).
- **Where it opens from**: the dashboard's field « Demander à Capi », in the three versions (`AskCapiKey`, the owner's « Un champ en haut », 2026-12-29); on a phone that field becomes the header's magnifier as the page moves ([how](web-shell.md), #1869); on its other pages, a magnifier in the pinned header, before the eye (the owner's choice, 2026-12-27), in the web (`SearchKey`) and in the app (`PageHeader`); on a computer, the first row of the sidebar, « Rechercher », and `⌘K` / `Ctrl K` from any page.
- **Its shape** (the owner's « Liste par groupes », 2026-12-27, chosen over tiles and over filter pills): a half panel on a phone, a centred window on a computer, of one height whatever is found, the field at its foot; the results under a small title per kind, each row its mark, its name and at most a few words or a figure at the end. Nothing typed shows what can be asked, six posters to ask in a tap ([« La mosaïque »](assistant.md#the-conversation-1670)). « Rien à ce nom. Envoyez pour demander. » when nothing matches.
- **Typing finds, sending asks**: the arrow at the field's end, and « Envoyer » on a phone's keyboard, send what is typed as a question; the results give way to the conversation until the panel closes.
- **A module switched off gives no result**: its pages leave the list (`searchPages`) and its route is never asked. A switch hides, nothing is recomputed (ADR 0013).
- **The words typed never reach a log**: the request log keeps the path only (#181), and neither app writes them anywhere. Nothing typed is kept once the panel closes.
- **« Mode discret »** hides the amounts of the rows: they go through the money formatter.

## The shared rule

`@capi/shared/search-everything` and `@capi/shared/search-pages`, used by the web and the app, never copied (#1329):

- `foldSearchText`: lower case, no accents, words apart by one space.
- `searchRank`: every typed word must match. A word matches the beginning of the name, else the beginning of one of its words, else, from three letters, the inside of a word; the other words of an item (`also`: a page's older name, what it holds, an account's bank) count after every name.
- `searchEverything`: the matches grouped by kind in the order above, five a group (`SEARCH_GROUP_LIMIT`), the best match first, then by name; pages keep the order of their list on a tie, the navigation's, so the main pages come first.
- `SEARCH_PAGES`: every page and settings screen by its address, the web's and the app's, with its other words. A new page gets its line there; `pages.test.ts` (web) refuses an address the web does not have, and the app sends the one it keeps elsewhere to its own (`ELSEWHERE` in `search/entries.tsx`).
- `owedWords`, `monthlyWords`: the few words at the end of a person's and a subscription's row. Operations are asked from two letters (`SEARCH_OPERATIONS_FROM`), five listed (`SEARCH_OPERATIONS_SHOWN`), after a pause in typing (`SEARCH_PAUSE_MS`).

## Where a result leads

| Result                       | Opens                                                |
| ---------------------------- | ---------------------------------------------------- |
| A page, a settings screen    | The page                                             |
| An account                   | Its page                                             |
| A subscription, a fixed cost | Abonnements                                          |
| A person                     | Their page of Remboursements                         |
| An envelope                  | Its page                                             |
| A category                   | Opérations on that category, every month             |
| An operation                 | Opérations on its month, with the words that find it |

## Web

`components/search/` (`SearchPanel`, mounted once by `routes/_app.tsx`; `SearchResults.tsx`; `entries.tsx` one small function per kind; `use-operations.ts`; the conversation: [the assistant](assistant.md#the-conversation-1670); `page-icons.ts`: a page's icon is the navigation's, else its settings screen's). Whether it is open lives in `lib/search-open.ts`, so the header and the sidebar (`app-nav`) open it without importing the panel, which itself reads the navigation. The admin account has no search (it holds no money).

- **Keyboard alone on a computer**: the field keeps the focus; ↑ ↓ move the current row (tinted, read out through `aria-activedescendant`), Entrée opens it, or asks when nothing is found (rows still those of the words before are never opened by it), Échap closes, ⌘K / Ctrl K closes too, or starts a new conversation when there is one. On a phone no row is current.
- The panel is a `Sheet` (`bottom` on a phone, `center` on a computer) of one steady height.

## Phone app

`src/search/` and the panel `/rechercher` (one line in `PANELS`): the same groups, rows and order, with the app's own discs. The list is first in the panel and the field lies over its end (`AskDock`), riding on the keyboard: on an iPhone a half panel gives its scroll view the whole frame. A tap closes the panel, then opens the page; for a category or an operation it first sets what Opérations lists (`operations/search.ts`).

## Not in it

Inside the vault's documents or the notes; Opérations keeps its own search and filters.
