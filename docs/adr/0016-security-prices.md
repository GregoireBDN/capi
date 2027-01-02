# ADR 0016 — Securities' closing prices from EODHD, for one account

- **Status**: Accepted (2026-12-29: the owner chose EODHD's free plan; 2027-01-01: one account served while EODHD is asked about the testers)
- **Date**: 2027-01-01
- **Issue**: #1656. Amends [ADR 0006](0006-security-positions.md) § 4, which left the price source without a provider

## Context

A line's price is typed or comes with a statement. ADR 0006 § 4 found no source both key-less and reliable, and left the seam: the `provider` price source, weaker than `statement` and `manual`. The owner wants each security's price without typing it, and chose EODHD's free plan, which needs an account and a key.

Read on EODHD's pages on 2027-01-01:

- **Calls**: the free plan has [20 calls a day](https://eodhd.com/help/limits), counted from midnight GMT. The [search API](https://eodhd.com/financial-apis/search-api-for-stocks-etfs-mutual-funds) takes an ISIN and answers, for one call, every listing with its last closing price, day and currency.
- **Who may use it**: the free plan is a personal plan. [Personal use](https://eodhd.com/help/personal-use) is one person, for their own investments. Showing the data to anyone else is not personal use, even in a free or invitation-only app. The [commercial plans](https://eodhd.com/commercial-pricing) start at $499 a month, and the first one forbids showing the data outside the company.

## Decision

1. **One account is served**, named by `SECURITY_PRICE_USER_EMAIL`, like the bank connection (ADR 0014). Everyone else types their prices. The owner asks EODHD whether the testers may be served; only a written agreement changes this, by amending this ADR.
2. **Off by default.** `SECURITY_PRICE_API_KEY` and `SECURITY_PRICE_USER_EMAIL` are set both or none (the API refuses to start with one). Without them nothing is called and nothing changes. Staging and the previews have neither.
3. **One call per security and day, on the search API by ISIN.** The listing must carry the same ISIN and be in euros; Paris is taken first, then Amsterdam, Brussels, Xetra, then any other. No ticker is kept, so there is no migration. A security quoted in another currency only is not priced.
4. **Behind an interface** (`positions/prices/security-price-provider.ts`): another source replaces `eodhd.provider.ts` alone.
5. **An hourly job** (`SecurityPricesJob`), from 6:00 in Paris: the securities the account holds today whose latest price is older than the last weekday, the oldest first, once a day each, within the 20 calls. A security just added gets its price within the hour. Beyond 20 securities, they take turns. A bank holiday costs one useless call per security.
6. **The price is written on the day it closed** as `provider`, never over another price of that day, in that user's own `security_prices` (#821), and their accounts' values are computed again from that day.
7. **A failure stops the run** and keeps the last prices: never an error on a page.
8. **Privacy**: a request carries an ISIN and the key. Never a quantity, an amount or a user. Prices are read from the JSON text into exact decimals. The key goes in the `Authorization` header, which EODHD accepts (tried on 2027-01-01 with its public demo key), never in the address; an error carries a closed reason only. Logs carry counts.

## Dividends (#1658, 2027-01-02)

The [dividends API](https://eodhd.com/financial-apis/api-splits-dividends) answers on the owner's free plan, one call for a year of one title, with the ex-dividend day, the payment day, the amount as paid and its currency. Same account, same 20 calls, same failures. Two differences: it takes the ticker, learnt from the search by ISIN and kept in memory only; and what it gives is **a proposal the owner confirms**, since it is before tax. Stored per user (`announced_dividends`), not as shared reference data: the licence covers one person.

EODHD refused the testers on the free plan (2027-01-02): a licence starts at about $400 a month, and $100 more for the dividends. Decision 1 stands.

## Tried with the owner's key (2027-01-01)

Four public ISINs a PEA commonly holds (three ETFs, one French share) were all found, each listed in Paris in euros, with the close of the last trading day (31 December 2026). For the share, that close is the one the end-of-day API gives as `close`, as traded. The same funds are also listed in Frankfurt, a day older: hence Paris first. No price is copied here: the plan does not allow publishing them.

## Consequences

- The value of a PEA or a compte-titres of the served account moves every trading day, with one computed value a day.
- The quantities stay those of the last statement or hand edit: a fresh price says nothing about them.
- The search of a security by name (#1657) does not use EODHD: it would spend the same 20 calls and show its data to the testers.

## Rejected

- **Serving every user from the owner's key**: against EODHD's terms; the account could be closed.
- **Twelve Data, Alpha Vantage**: no dividends on the free plan for the first, Paris not confirmed for the second. **Yahoo**: no documented API.
- **The end-of-day API**: it needs a ticker, so a search first, hence two calls and a column.
