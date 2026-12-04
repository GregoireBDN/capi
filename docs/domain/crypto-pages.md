# Crypto: stored and live values, daily values and pages

Part of [crypto](crypto.md), split by #627. The domain rules, workflow conventions and architecture of [`CLAUDE.md`](../../CLAUDE.md) apply here too.

## Stored first, live second

- **Stored first, live second** (#381, `components/crypto/live-refresh.ts`): the crypto reads (`GET /api/crypto/portfolio`, `GET /api/crypto/summary`, `GET /api/accounts/:id/holdings`) answer **from the database only**: stored holdings, last known prices (`priceStale` after the TTL), last sync times, invested amounts;
  never a price request or a chain read (`crypto.service.spec.ts` builds them with a price provider and chain clients that fail if called).
  They say `refreshDue` when a live step would do something (a price older than the TTL not asked within it, `CryptoPricesService.refreshDue`; a wallet due a sync, `WalletSyncService.syncDueFor`; both from memory, no request).
  The live step is **a separate request the page fires after showing the stored values** (`useLiveRefresh`: once `refreshDue`, at most every 30 s per page): `POST /api/crypto/portfolio/refresh?mode=auto` (Crypto) or `POST /api/accounts/:id/holdings/valuate?mode=auto` (wallet, exchange and manual pages), which only syncs the wallets due and asks the prices older than the TTL, then answers the same DTO, written into the cache; `mode=force` (the default) stays « Actualiser ».
  It is silent (no toast); a failed request marks the cached data `refreshFailed`, so the stored values stay with the usual stale notes, never an error page.
  No route-loader prefetch (the session cookies don't reach the generated client during SSR): the React Query cache shows a page again at once, read again behind it.
  Loaders only where something loads: on a first load (nothing cached) one skeleton per card, shaped like it with its title (`components/crypto/skeletons.tsx`);
  once data is shown, the live step only replaces a status line in place (« Actualisation des cours… », « Lecture des chaînes… », « Wallet · lecture en cours… », the price age of « Avoirs »), and the stale notes (« Cours non actualisés », « Non à jour », « non à jour ») wait for it (`pricesSettling`, `staleShown`), so a visit after the TTL shows no flash of warnings; no card goes back to a skeleton.

## One value per day

- **One value per day, written on schedule** (#366, `crypto/daily-close/`): page loads, « Actualiser » and syncs only compute **today's live value** (holdings × the last known prices, `AccountHoldingsDto.snapshot`, never stored; `GET /api/accounts/:id/performance` gives it as `live`, the last point of the history, and counts it in the figures: value, change since yesterday's close, gain).
  The **daily close** (`CryptoDailyCloseService`, a plain `setTimeout` started by `main.ts` only, never by specs or scripts; `CRYPTO_DAILY_CLOSE_ENABLED=false` turns it off) writes one `computed` `balance_snapshot` per open crypto account and day, the holdings at the end of the day × that day's closing price, upserted on (account, day), never over a typed value: `CLOSE_MINUTES_AFTER_MIDNIGHT` (5) after midnight Europe/Paris for the days before, and on boot (10 s after) to catch up the days missed, up to `CLOSE_CATCH_UP_DAYS` (31) back; runs are serialized and idempotent (one API instance).
  Closing prices are kept in **`crypto_price_history`** (asset id, day, exact EUR price, `provider` / `manual`; `CryptoPriceHistoryService`): from the provider's daily history (`PriceProvider.fetchEurHistory`, CoinGecko `coins/:id/market_chart?interval=daily`, one request per asset, only its id sent, paced by `historyIntervalMs` (2 s), at most `PRICE_HISTORY_MAX_DAYS` = 365 days on the key-less API;
  a day's close is the point nearest to its end in Paris within 3 h: the 00:00 UTC point, or the current price right after midnight), else the manual price for the days from the one it was set (price API off, or an asset it does not know: 404).
  A missing price leaves the day without a point (never a 500); a failed request makes the close run again an hour later.
  It writes the value only: the invested amount is computed on read (#370). **Exchanges**: their history is rebuilt from their movements (`exchangeLinesByDay`: `computeHoldings` at the end of each day, plus the euros waiting from the replay, #373) over the 365 days the prices go back, on boot and in the background after an import is committed or undone (`requestRebuild`);
  older values stay. **Wallets and manual accounts**: their quantities at each day's end are what their observed movements (#373) had added up to by then;
  one without any yet (lines typed directly) counts its lines as they are, a line typed by hand from the day it was created; an edit is not backdated.
  A **first** value of 0 € (lines at 0, nothing synced yet) is never stored nor shown: the account stays "not valued yet" (#207).
  The net worth and the account lists read the stored values, so a crypto account shows yesterday's close there; the crypto pages show the live value.
  Logs carry counts only.

## The Crypto page

- The **Crypto** page (#295, `/crypto`, `components/crypto/CryptoPage.tsx`; opened from its one row on Comptes since #713, `accounts/crypto-row.ts`, back link « ‹ Comptes », direction « A.
  Actifs puis comptes », chosen in #295) is the portfolio, from `GET /api/crypto/portfolio` (`crypto/portfolio.ts` `aggregatePortfolio`: every open crypto account valued like `summary`, its lines summed per price id with exact quantities (`sumDecimals`), the value the sum of the lines' values so it equals the accounts' total, the change over 24 hours (`changeOverDay`), each account's cost of the asset from the replay (#373: `investedCents` the coins of known cost, `unknownQuantity` the others, the gain on the known ones), fiat lines (`FIAT_TICKERS`) left out, contract-only tokens `priceable: false`;
  the totals' value adds the euros waiting on exchanges (`fiatCents`), their invested amount is the cost of every priced coin of known cost plus those euros, `withoutInvestedCount` / `withoutInvestedSymbols` / `unknown` the coins of unknown cost, `realised` the sales' gains;
  then the accounts with `updatedAt`: an exchange's last committed export, a wallet's last sync, a manual account's last edited line).
  One card per row: « Valeur de vos cryptos » (the total, « +… sur 24 h », « Investi … · résultat … (hors SOL) », one status line per thing wrong, the split by asset), « Actifs » (one row per asset, like the dashboard's accounts: name over its quantity (and where, « 2 comptes », when the row has room) on the left, value over the change on the right beside a ⌄ that turns over when open;
  tapping it unfolds each account holding it as a bar of its share of the asset, linking to its page, then « Investi », « Résultat » and « Cours » as tiles, one per line below 400px of row, owner's « plus visuel », 20 Nov;
  « Sans cours » last), « Où sont mes cryptos » (each account: name over how it is fed and how fresh, a small icon first saying what happened (export, read, edit), only the day below 400px of row;
  the value centred beside the chevron; `accountFreshness` in `portfolio-view.ts`: « à importer » / « à mettre à jour » after `EXPORT_STALE_DAYS` (31) for an exchange, « lecture en échec » for a wallet;
  opening its page; adding one is « Ajouter des cryptos » of the page's « ⋮ », #386).
  One « Actualiser » page action (`POST /api/crypto/portfolio/refresh`, session only: syncs every open wallet when the server reads wallets, each at most every 30 s, then forces the prices;
  offered when prices or a wallet can be read) and one « Ajouter » (`AddCryptoSheet`, a full-screen page on phones, a dialog elsewhere, three steps, one decision per screen with « Retour » and « Étape n sur 3 »): 1.
  « D’où viennent ces cryptos ? » (une plateforme / un wallet / saisie manuelle, a tap moves on); 2. a platform (the exchanges already followed to add an export to, Binance or Coinbase, « Une autre plateforme » whose exports are not read going to the manual entry) then its export (the account is created with the first upload, `previewExport`), or a wallet (Ledger, Trezor, MetaMask, another with its name) then its public keys (`NewWalletKeys`, `WalletSyncOffNotice`), or an asset (`AssetPicker`) then the quantity, the invested amount, a manual price without the price API and « Où sont-elles ? » (a manual account or a new one, named or « Crypto »); 3. the summary (the export's `Preview` and « Importer n lignes », dropping the pending import on « Retour » or close;
  the wallet's keys masked and « Ajouter le wallet », then its page; the line and « Ajouter »).
  `HoldingEditor` only adds or edits a line typed by hand on a known account (account pages), in steps (#323): « Actif » (the search alone, its results running down the sheet), « Quantité » (quantity and invested amount, decimal pad), « Détails » (sous-compte, manual price, note);
  an edit keeps its asset and opens at the quantity, « Supprimer » beside « Suivant » / « Enregistrer » on each of its steps.
  A manual or exchange account's lines (`HoldingsPanel`, owner's « A.
  Deux lignes ») take two rows: where the line is held (else the coin's name) and its value, then the quantity and the gain or why there is no value; from 1 000 € without cents (`rowAmount` / `rowGain`); the price age once in the card's description, the price, invested amount and note in the editor; the whole row opens it.
  Assets are drawn with `AssetBadge` (`components/crypto/AssetBadge.tsx`: the ticker on a disc in the coin's own colour from `asset-colors.ts`, BTC orange, ETH blue…, near-black text on light discs;
  else its split part's palette colour; 32px in rows inside an `@container`, 24px `sm` in the asset search and the editor's recap), and `splitParts` gives a coin its own colour too, the palette going to the others, so a badge and its part of the split match.
  `GET /api/crypto/summary` and `POST /api/crypto/valuate` (per account) stay in the API; the web no longer reads them.
