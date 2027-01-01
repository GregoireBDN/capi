# Crypto: adding one's cryptos

Part of [crypto](crypto.md). The domain rules, workflow conventions and architecture of [`CLAUDE.md`](../../CLAUDE.md) apply here too.

« Ajouter des cryptos » (#1954) is **one journey in two places**: behind the round « + » of the Crypto page (a half panel; a centred one on a computer) and behind « Crypto » in the first steps, on their blue screens. It replaced a list of sources where a wallet could not be connected from the first steps, a search nobody could read on the blue, and an export the app could not take.

## The screens

What comes next is decided once, in `@capi/shared/crypto-add` (`CryptoAddScreen` and its moves, pure, tested); the web (`components/crypto/add/`) and the app (`src/crypto/add/`) draw it. `InPanel` tells the panel from the first steps: in a panel the place names the panel and ‹ goes back, in the first steps « Retour » and « Continuer » sit side by side.

1. **« Elles sont où ? »**: « Une plateforme », « Un wallet », or « Taper mes cryptos », which needs no place. Then **« Ta plateforme ? »** or **« Ton wallet ? »**, the same list as « Ta banque ? » of a statement (the owner, 2027-01-01, over logo tiles all on one screen): a search, the logo and the name one a line, under it where its statement is (« Sur le site », « À la main ») or what is read (« Bitcoin, Ethereum »), a tick in the ›'s place on the ones already there. A search also finds the other list's. « Autre plateforme » types coins, « Autre wallet » takes an address; a name not in the list is offered as typed (« Ajouter « … » »).
2. **A platform whose statement Capi reads** (Binance, Coinbase, Kraken, Bitpanda, Crypto.com, Bitstamp): « Sur le site » or « Dans l'appli », then its drawn steps, the same as a bank's ([export guides](imports.md#export-guides-1593-1594), `GuideStep`); « J'ai déjà mon fichier » and « Taper mes cryptos » under the two places. On a computer the last screen is a drop zone.
   Then **« Capi a lu »**: each coin with what the account will hold, what to check (unknown operations, bad lines, a ticker to choose), the lines folded; nothing is written before « Continuer », and leaving drops the pending import.
3. **A wallet**: what is there (Bitcoin, Ethereum, another coin typed by hand), the steps to its **public address**, then the address pasted. Read in the clear as it is typed (`@capi/shared/crypto-address`): its network, or why it is refused; a secret phrase or a private key is refused before anything is sent (« C'est secret : ne le donne jamais »). A wallet followed already also takes its Ledger Live history.
4. **Any other place, or none**: « Tu as quoi ? », a search and the coins one under the other, the total on top; a coin opens the same card as a PEA's title ([« Comme un courtier »](investments.md#titles-never-a-value-typed-1955)): its logo, « 1 BTC = 82 500,00 € » from the day's price (`GET /api/crypto/prices/:assetId`), what it adds up to as the big figure, « Quantité »; a price is asked only when none is known, « Payé en tout » is never needed.
5. **One after the other** (the owner, 2027-01-01): what was just added joins « Tes cryptos », the total and one line a place (`cryptoAccountLine`), and « Ajouter autre chose » at the end of the list starts again at « Elles sont où ? ».

## Rules

- **The account is made with the first thing that goes in it**, never before: named after its place, never like another one (`newCryptoAccount`). A place with an account gets its next coins there; with several, « Dans lequel ? ».
- **The places** are `CRYPTO_PLACES` (`@capi/shared/crypto-places`): a name, initials and a colour, its logo when Capi carries one (`public/crypto-places/`, `SOURCES.md` beside the files; never fetched), the provider and guide of a platform whose export is read, what a wallet can be followed by (`reads`). A new one is one line there. Solana addresses are not read: a Solana wallet's coins are typed.
- **The guides** (`@capi/shared/crypto-guides/`) are `BankGuide`s with their public source and the day it was read; **followed by nobody yet** (`checkedOn: null`).
- **The module**: the search, the prices and the files answer 404 while the « Crypto » module is off, as it is in the first steps. `welcome/CryptoStep.tsx` switches it on as it opens, and off again when one leaves with no crypto account.
- **Closed to the testers for now** ([modules still being tried](modules.md#modules-still-being-tried)): « Crypto » is greyed, « Bientôt », in the first steps, and the panel is behind the Crypto page's own gate (`Gated` in the app, the page's on the web), from a typed address too.
- **« Tu as »** of the first steps counts coins at their value of the moment (`withCoinsWorth`, `GET /api/crypto/portfolio`): the account's own balance is written by the [daily close](crypto-pages.md#stored-first-live-second-381), the night after.
- **Off on a server** (`WALLET_SYNC_ENABLED`, `PRICE_API_ENABLED`, as on staging and the previews): the address is kept and the end says it will be read later; a coin without a price asks one.
- **« Coller »** in the app needs `expo-clipboard`, a native module: an installed app has it from its next build on.
