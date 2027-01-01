# Crypto

Split into four files by #627, so a thread loads only the part it changes. The headings below keep the old anchors, so older links still land.

## In short

Moved word for word from `CLAUDE.md` by #692, which keeps each rule in a line or two and links here.

- Crypto accounts hold **holdings** (`crypto_holdings`: asset, location label such as a wallet or exchange, quantity, optional invested cents). Quantities (`numeric(38, 18)`) and EUR prices (`numeric(38, 12)`) are **exact decimal strings** handled with the BigInt helper in `apps/api/src/common/decimal.ts` (shared with a PEA's lines, #413); never `parseFloat` them. Value = round half to even of quantity × price, in cents.
- Prices come from a key-less public API, **server-side only**, cached and kept as last known price when the API fails (flagged stale, never a 500). The crypto reads answer from the database only; the live step is a separate request.

- **Ledger Live imports** (#426): a wallet takes its Ledger Live operations history like an exchange its export (preview, dedupe hash with occurrence index, nothing written before the commit, session only); its holdings stay the chain's, its observed movements are rewritten around the imported ones so **observed and imported movements never both count**; transfers are matched **by transaction hash** first, then by the rules. Only a SHA-256 of the transaction hash is stored (`tx_hash_digest`), never the hash, an address or the xpub column.

Details (prices, cost basis, observed movements, wallet sync, exchange and Ledger Live imports, daily values, adding one's cryptos, the crypto pages): [`docs/domain/crypto.md`](crypto.md).

| File                                       | What it holds                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------- |
| [`crypto-holdings.md`](crypto-holdings.md) | Holdings and prices, the cost basis and its replay, the cost on the crypto pages |
| [`crypto-wallets.md`](crypto-wallets.md)   | Sources, wallet sync, the wallet page, observed movements and matching           |
| [`crypto-add.md`](crypto-add.md)           | « Ajouter des cryptos »: by logo, statement, address or quantity                 |
| [`crypto-imports.md`](crypto-imports.md)   | Exchange imports, Ledger Live imports                                            |
| [`crypto-pages.md`](crypto-pages.md)       | Stored first and live second, one value per day, the Crypto page                 |

## Holdings and prices

Moved to [`crypto-holdings.md`](crypto-holdings.md#holdings-and-prices).

## Cost basis and observed movements

The cost basis moved to [`crypto-holdings.md`](crypto-holdings.md#cost-basis), observed movements and matching to [`crypto-wallets.md`](crypto-wallets.md#observed-movements-and-matching).

## Stored first, live second

Moved to [`crypto-pages.md`](crypto-pages.md#stored-first-live-second).

## One value per day

Moved to [`crypto-pages.md`](crypto-pages.md#one-value-per-day).

## Sources, wallet sync and the wallet page

Moved to [`crypto-wallets.md`](crypto-wallets.md#sources-wallet-sync-and-the-wallet-page).

## The Crypto page

Moved to [`crypto-pages.md`](crypto-pages.md#the-crypto-page).

## Exchange imports

Moved to [`crypto-imports.md`](crypto-imports.md#exchange-imports).

## Ledger Live imports

Moved to [`crypto-imports.md`](crypto-imports.md#ledger-live-imports).
