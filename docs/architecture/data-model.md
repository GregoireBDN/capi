# Data model

Audit of the PostgreSQL model against the product's needs (#362, 20/11/2026). It describes the model as it is on `main` after migration `0034_prepaid_subscriptions`, maps the needs onto it and ranks what strains. The target model and the migration path are in [ADR 0005](../adr/0005-data-model-consolidation.md).

**Since the audit.** #367 (R3, R4, R7, migration `0039_db_hygiene`) moved the rules marked « code » below into check constraints, added the generated bank columns and their index, and turned every time stamp into `timestamptz` with `updated_at` kept by a trigger; this document marks those places « DB (#367) ».

Since written: R2 was built by #370 with #373 (the cost follows the coins); the tables below describe the model before it unless they say so. Open work taken into account: #357 (split part's kind, PR #363: the view reads a part's category kind, no column), #358 (crypto invested base, in progress: `accounts.invested_base_cents` / `invested_base_on`), #359 (contacts, money owed to the owner, prototypes in PR #361), #360 (one set of investment figures, prototypes).

**How it was checked.** Schemas (`apps/api/src/**/*.schema.ts`), the 35 migrations (`apps/api/drizzle/0000` → `0034`) and the services that enforce the rules. Queries were run on a throwaway database seeded with `pnpm db:demo --reset` (synthetic data only), then on a ×20 synthetic copy of its transactions (15 300 rows, several times the owner's volume) for the query plans. No production data was read.

## 1. What the app manages

| Concept                                      | Where it lives                                                                                                                                                                                                            | Invariants, and who enforces them                                                                                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Money moved**: bank rows                   | `transactions` (`import_id` set, `manual = false`), `imports`                                                                                                                                                             | dedupe hash unique per account (DB); `manual` ⇔ no import ⇔ `manual:` hash (DB, #367); bank values kept when corrected (`original_*`, code; read through `bank_*`, DB) ; continuity with `balance_after_cents` (code)                                                                        |
| Manual entries                               | `transactions` (`manual = true`, `import_id` null, `manual:<uuid>` hash)                                                                                                                                                  | never in the future, meal-voucher daily cap, replaced by the matching bank row (code)                                                                                                                                                                                                        |
| Captured, offline payments (#1017, #1293)    | `transactions` (`manual`, `capture_source`, `to_confirm`, `capture_key`, `captured_amount` / `captured_currency`, `declined_doubt`)                                                                                       | capture columns on manual rows only, « à confirmer » on captured lines only, one line per user and key, a foreign amount with its non-EUR currency (constraints)                                                                                                                             |
| Cards of captured payments (#1018)           | `capture_cards` (`name` under the user's key, `account_id`)                                                                                                                                                               | a card pays from an account of its own owner (composite key), name encrypted (trigger)                                                                                                                                                                                                       |
| Ways of noting a payment used (#1781)        | `capture_ways` (`source`)                                                                                                                                                                                                 | one row per user and source, phone sources only (unique, check)                                                                                                                                                                                                                              |
| Invitation to « Saisie automatique » (#1866) | `capture_invites` (`times_shown`, `last_shown_on`, `done_at`)                                                                                                                                                             | one row per user (unique), shown once or twice (check)                                                                                                                                                                                                                                       |
| Transfers                                    | `transactions.kind = 'transfer'` + `counterpart_account_id`; `crypto_movements.counterpart_account_id`                                                                                                                    | never income or expense (code, everywhere); counterpart ≠ own account (DB); counterpart only on transfers (DB, #367)                                                                                                                                                                         |
| Refunds                                      | an `expense` row with a positive amount in an expense category, never a category of its own (#1834)                                                                                                                       | reduces the category's spending (code: budgets, spending)                                                                                                                                                                                                                                    |
| Splits                                       | `transaction_splits` + the `transaction_lines` view                                                                                                                                                                       | 2–20 parts, same sign, sum = amount (code); largest part's category copied on the transaction (code)                                                                                                                                                                                         |
| Shares owed by others (#359)                 | `receivables` (one per expense and person), `receivable_payments`, `receivable_advances`                                                                                                                                  | the owner's part only is counted: the shared part and a linked repayment count neither way (`transaction_lines`)                                                                                                                                                                             |
| **Classification**: category                 | `transactions.category_id`, `transaction_splits.category_id`, `categories`                                                                                                                                                | category kind fixed once used (code)                                                                                                                                                                                                                                                         |
| Kind                                         | `categories.kind`; `transactions.kind` its copy on a categorized row (#368), free only without a category; a line's kind is its category's                                                                                | trigger `transactions_kind_follows_category` keeps the copy equal (DB, #368); `transaction_lines.kind = coalesce(category kind, t.kind)`                                                                                                                                                     |
| One-off, review, note                        | `transactions.is_one_off`, `needs_review`, `note`; prepaid payments count as one-off in the view                                                                                                                          | uncategorized ⇒ in review (code)                                                                                                                                                                                                                                                             |
| Rules                                        | `categorization_rules`                                                                                                                                                                                                    | computed order: `priority`, specificity, `position` (code)                                                                                                                                                                                                                                   |
| **Value held**: cash balance                 | computed from `transactions` (bank values) anchored on `balance_after_cents` or a `balance_snapshots` row                                                                                                                 | code (`AccountsService.loadBalances`)                                                                                                                                                                                                                                                        |
| Investment value                             | `balance_snapshots.value_cents`, one per account and day (DB unique)                                                                                                                                                      | crypto: one `computed` point per day, written by the daily close (#366); `source` checked by a trigger                                                                                                                                                                                       |
| Crypto holdings                              | `crypto_holdings` (origins `import`, `sync`, `manual`)                                                                                                                                                                    | each origin replaced only by its own writer (code); quantity ≥ 0 (DB)                                                                                                                                                                                                                        |
| Invested amount                              | `balance_snapshots.contributions_cents` (typed or computed), linked transfers (`transactions.counterpart_account_id`), `crypto_holdings.invested_cents`, `crypto_movements.cost_cents`, `accounts.invested_base_*` (#358) | merged by `investments/performance.ts` and `crypto/valuation.ts` (code)                                                                                                                                                                                                                      |
| **Plans**: budgets and planned income        | `budgets` (effective-dated, carried over)                                                                                                                                                                                 | first of month, target > 0 (DB); transfer categories refused, income never tracked (code)                                                                                                                                                                                                    |
| Tracked budget lines (« Budgets suivis »)    | `budgets.tracked`                                                                                                                                                                                                         | code                                                                                                                                                                                                                                                                                         |
| Envelopes (money set aside, #429)            | `envelopes`, `envelope_movements` (ledger per account), `envelope_split_keys`, `envelope_categories`, `envelope_offer_dismissals`, `envelope_budget_lines` (#940), `envelope_line_payments`                               | ADR 0008: a movement agrees with its transaction, transfer legs balance, a key ≤ 100 % per account, expense categories only (DB triggers); never below zero on the owner's moves (code)                                                                                                      |
| Dashboard layout (#495)                      | `dashboard_widgets`, `dashboard_widget_accounts`, `dashboard_widget_envelopes`                                                                                                                                            | each element once, one per place; accounts / envelopes only on the elements that take them and only while chosen ones are shown (checks + triggers); a deleted account or envelope leaves the element (cascade)                                                                              |
| Payslips (#791)                              | `payslips`                                                                                                                                                                                                                | information only, never income; one per employer and month (blind index), one per bank row; amounts ≥ 0, net ≤ gross, tax ≤ net before tax, paid near its month (checks); a linked bank row is money in of exactly the net paid (trigger), unlinked when deleted or its amount changes       |
| Payslip lines (#842)                         | `payslip_lines` (cascade-deleted with its payslip)                                                                                                                                                                        |
| Savings target                               | `app_settings` (`savings.monthly_target_cents`)                                                                                                                                                                           | code                                                                                                                                                                                                                                                                                         |
| Recurring items, prepaid plans, cancellation | `recurring_items` (+ `transactions.prepaid_item_id`, `series_item_id`)                                                                                                                                                    | detection never overwrites the owner's columns (code); term 2–60, debits only, `ended_on` on confirmed only; a credit left positive on a debit charged every period, no plan start or credit on a prepaid item (#914) (DB); `icon` (#1217) under the user's key, its form checked by the API |
| Forecast, coverage                           | computed only (`forecast/`, `coverage/`)                                                                                                                                                                                  | —                                                                                                                                                                                                                                                                                            |
| **Closings**: month close                    | `month_closes` (`report` jsonb frozen at the close, `report_version`)                                                                                                                                                     | closed ⇔ report ⇔ report version (DB); ticks only on `recurring`, `budget`, `savings` (DB, #367)                                                                                                                                                                                             |
| **Notifications** (#721)                     | `push_subscriptions`, `native_devices`, `notification_preferences`, `notification_settings`, `notification_scopes`, `notification_alerts`, `notification_queue`, `web_push_keys`                                          |
| Modules switched (#980, ADR 0013)            | `user_modules`                                                                                                                                                                                                            | one row per module switched (none = its default); a known module, never on with what it depends on off (deferred trigger, `module_registry()`)                                                                                                                                               |
| **Access** (not finance)                     | `users`, sessions, passkeys, tokens, OAuth                                                                                                                                                                                | see their ADRs                                                                                                                                                                                                                                                                               |

## 2. Entity-relationship diagrams

Columns shown are the ones that carry meaning; every table also has `id` (uuid), `created_at` and `updated_at` (`coreColumns`, `timestamptz`; `updated_at` kept by the `set_updated_at()` trigger, #367).

### Ledger, classification and plans

```mermaid
erDiagram
  accounts ||--o{ transactions : "account_id (restrict)"
  accounts ||--o{ imports : "account_id (restrict)"
  import_profiles |o--o{ imports : "profile_id (set null)"
  imports ||--o{ transactions : "import_id (cascade)"
  accounts |o--o{ transactions : "counterpart_account_id (set null)"
  categories |o--o{ transactions : "category_id (set null)"
  categorization_rules |o--o{ transactions : "rule_id (set null)"
  recurring_items |o--o{ transactions : "prepaid_item_id (set null)"
  recurring_items |o--o{ transactions : "series_item_id (set null)"
  transactions ||--o{ transaction_splits : "transaction_id (cascade)"
  categories ||--o{ transaction_splits : "category_id (restrict)"
  categories ||--o{ categorization_rules : "category_id (cascade)"
  accounts |o--o{ categorization_rules : "account_id (cascade), counterpart_account_id (set null)"
  categories ||--o{ budgets : "category_id (cascade)"
  accounts ||--o{ recurring_items : "account_id (cascade)"
  categories |o--o{ recurring_items : "category_id (set null)"
  accounts ||--o{ balance_snapshots : "account_id (cascade)"
  accounts ||--o{ savings_rates : "account_id (cascade)"
  accounts ||--o{ dividend_refusals : "account_id (cascade)"
  announced_dividends ||--o{ dividend_refusals : "announced_id (cascade)"
  announced_dividends |o--o{ dividends : "announced_id (set null)"
  envelopes ||--o{ envelope_movements : "envelope_id (cascade)"
  transactions |o--o{ payslips : "transaction_id (set null)"
  payslips ||--o{ payslip_lines : "payslip_id (cascade)"
  accounts ||--o{ envelope_movements : "account_id (cascade)"
  transactions |o--o{ envelope_movements : "transaction_id (cascade)"
  envelopes ||--o{ envelope_split_keys : "envelope_id (cascade)"
  accounts |o--o{ assistant_words : "account_id (cascade)"
  categories |o--o{ assistant_words : "category_id (cascade)"
  contacts |o--o{ assistant_words : "contact_id (cascade)"
  envelopes |o--o{ assistant_words : "envelope_id (cascade)"
  accounts ||--o{ envelope_split_keys : "account_id (cascade)"
  envelopes ||--o{ envelope_categories : "envelope_id (cascade)"
  envelopes ||--o{ envelope_budget_lines : "envelope_id (cascade)"
  envelope_budget_lines ||--o{ envelope_line_payments : "line_id (cascade)"
  transactions ||--o| envelope_line_payments : "transaction_id (cascade)"

  accounts {
    varchar name
    account_type type
    varchar institution
    int position
    timestamptz archived_at
    boolean balance_only
    crypto_account_source crypto_source
    crypto_exchange_provider crypto_provider
    timestamptz crypto_synced_at
    timestamptz crypto_sync_failed_at
  }
  transactions {
    date booking_date
    date value_date
    bigint amount_cents "signed"
    bigint balance_after_cents "bank running balance"
    text raw_label
    varchar merchant
    transaction_kind kind
    bool auto_filed
    bool needs_review
    bool is_one_off
    text note
    bool manual
    bigint original_amount_cents "bank value when corrected"
    date original_booking_date "bank value when corrected"
    bigint bank_amount_cents "generated: original or own"
    date bank_booking_date "generated: original or own"
    varchar dedupe_hash "unique per account"
    jsonb absorbed_manual "manual entry absorbed on reconciliation"
  }
  transaction_splits {
    bigint amount_cents
    int position
  }
  imports {
    import_source source
    uuid profile_id "csv_profile only"
    varchar file_hash
    date period_start
    date period_end
    jsonb preview "null once committed"
    timestamptz committed_at
  }
  categories {
    varchar slug "unique"
    varchar name
    transaction_kind kind
    varchar color
    varchar icon
    timestamptz archived_at
  }
  deleted_default_categories {
    varchar slug "unique"
  }
  categorization_rules {
    int position "creation order"
    int priority
    bool enabled
    rule_match_type match_type
    varchar label_pattern
    bigint min_amount_cents
    bigint max_amount_cents
    transaction_kind kind "override"
    varchar merchant
  }
  budgets {
    date effective_from "first of month"
    int monthly_target_cents "null ends it"
    text note
    bool tracked
  }
  recurring_items {
    varchar merchant_key
    recurring_direction direction
    varchar name
    recurring_status status
    bool is_fixed_cost
    bool is_subscription
    bigint amount_cents
    recurring_cadence cadence
    recurring_cadence cadence_override
    bigint typical_amount_cents
    real confidence
    date last_seen_date
    date next_expected_date
    date ended_on
    smallint term_months
    date renewal_kept_on
  }
  balance_snapshots {
    date date "unique per account"
    bigint value_cents
    bigint contributions_cents "typed or computed"
    text note
    snapshot_source source "typed | computed (#366) | estimated (#939)"
  }
  app_settings {
    varchar key "unique"
    jsonb value
  }
  month_closes {
    varchar month "YYYY-MM, unique"
    text notes
    text_array acknowledged
    timestamptz closed_at
    jsonb report "frozen MonthReportDto"
    smallint report_version "shape of report"
  }
```

`transaction_lines` (view): one row per transaction, or one per split part (`split_id`, the part's category and amount, everything else from the transaction); `is_one_off` is also true for prepaid payments. Read by spending, budgets, envelopes, month close, savings flows, categories usage and the transaction totals.

### Investments and crypto

```mermaid
erDiagram
  accounts ||--o{ balance_snapshots : "account_id (cascade)"
  accounts ||--o{ crypto_holdings : "account_id (cascade)"
  accounts ||--o{ crypto_wallet_keys : "account_id (cascade)"
  crypto_wallet_keys ||--o{ crypto_bitcoin_scans : "key_id (cascade)"
  crypto_bitcoin_scans ||--o{ crypto_bitcoin_scan_addresses : "scan_id (cascade)"
  accounts ||--o{ crypto_wallet_tokens : "account_id (cascade)"
  accounts ||--o{ crypto_imports : "account_id (restrict)"
  crypto_imports ||--o{ crypto_movements : "import_id (cascade)"
  accounts ||--o{ crypto_movements : "account_id (cascade)"
  accounts |o--o{ crypto_movements : "counterpart_account_id (set null)"

  crypto_holdings {
    varchar asset_id "price id"
    varchar symbol
    varchar name
    numeric quantity "38,18"
    varchar location
    bigint invested_cents
    text note
    crypto_holding_origin origin
  }
  crypto_prices {
    varchar asset_id "unique"
    numeric price_eur "38,12"
    numeric change_24h_percent
    crypto_price_source source
    timestamptz fetched_at
  }
  crypto_price_history {
    varchar asset_id "unique with day"
    date day
    numeric price_eur "38,12"
    crypto_price_source source
  }
  crypto_asset_aliases {
    varchar ticker "unique"
    varchar asset_id
  }
  crypto_wallet_keys {
    crypto_key_family family
    varchar public_key "unique"
    crypto_chain_array chains
    bitcoin_address_type_array address_types
    bool detect_address_types
    text sync_key "enc:v1 copy, #749"
  }
  crypto_bitcoin_scans {
    bitcoin_address_type address_type
    timestamptz pass_started_at
    timestamptz completed_at
  }
  crypto_bitcoin_scan_addresses {
    smallint branch
    int address_index
    bool used
    bigint balance_sats
    timestamptz read_at
  }
  crypto_wallet_tokens {
    varchar asset_id
    crypto_chain chain
    varchar contract
    smallint decimals
  }
  crypto_imports {
    crypto_import_format format
    varchar file_hash
    timestamptz period_start
    timestamptz period_end
    jsonb preview "null once committed"
    timestamptz committed_at
  }
  crypto_movements {
    timestamptz occurred_at
    varchar operation
    crypto_movement_kind kind
    varchar asset "ticker"
    numeric quantity "signed"
    bigint eur_cents
    bigint cost_cents "withdrawals, computed"
    varchar dedupe_hash "unique per account"
    varchar tx_hash_digest "SHA-256 of the tx hash, export lines"
  }
```

`crypto_prices` is keyed by asset id, with no foreign key: the feed's prices, shared by every account and written by the price feed only (#821). `crypto_asset_aliases` and `crypto_manual_prices` are each user's own.

### Access (single owner)

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "cascade"
  users ||--o{ password_reset_tokens : "cascade"
  users ||--o{ email_verification_tokens : "cascade"
  users ||--o{ webauthn_credentials : "cascade"
  users ||--o{ user_identities : "cascade"
  users ||--o| totp_factors : "cascade (#566)"
  users ||--o{ recovery_codes : "cascade (#566)"
  users ||--o{ email_sign_in_codes : "cascade (#566)"
  users ||--o| user_keys : "cascade"
  user_keys ||--o{ user_key_wrappers : "cascade"
  users ||--o{ documents : "cascade"
  transactions |o--o| documents : "receipt, set null"
  recurring_items |o--o| documents : "cancellation proof, set null"
  webauthn_credentials ||--o| user_key_wrappers : "cascade"
  users |o--o{ webauthn_challenges : "cascade"
  users ||--o{ personal_access_tokens : "cascade"
  personal_access_tokens ||--o{ access_token_audit : "cascade"
  users ||--o{ oauth_grants : "cascade"
  oauth_clients ||--o{ oauth_grants : "cascade"
  oauth_clients ||--o{ oauth_authorization_codes : "cascade"
  oauth_grants |o--o{ oauth_authorization_codes : "cascade"
  oauth_grants ||--o{ oauth_tokens : "cascade"
  oauth_grants ||--o{ oauth_audit : "cascade"
  personal_access_tokens |o--o{ assistant_actions : "cascade"
  oauth_grants |o--o{ assistant_actions : "cascade"
```

These 13 tables (and `assistant_actions`, #1058, the assistants' journal) are covered by [`docs/domain/auth-and-sessions.md`](../domain/auth-and-sessions.md) (Auth, Passkeys, Personal access tokens) and ADR 0003; the audit found nothing to change in them beyond the hygiene points of § 6 (time zones).

## 3. Tables

39 tables and one view. « DB » = enforced by a constraint; « code » = enforced only by the services.

### Ledger

- **`accounts`** — the owner's accounts, seven types. Crypto columns: `crypto_source` iff `type = 'crypto'` (DB), `crypto_provider` iff source `exchange` (DB); `crypto_synced_at` / `crypto_sync_failed_at` only on crypto accounts (DB, #367). `balance_only` (« Solde seul », #775): checking or savings only (DB), no import on it and none before switching to it (triggers). Archive rather than delete; delete is one DB transaction across every dependant (code, `DELETE /api/accounts/:id`).
- **`transactions`** — bank rows, manual entries and the spreadsheet history in one table. Unique `(account_id, dedupe_hash)` (DB). Counterpart ≠ own account (DB). Since #367 (DB): counterpart only on transfers, prepaid link only on expenses, `manual` ⇔ no import ⇔ `manual:` hash, since #747 a `k:` hash is 62 hex and a bank row of a user whose text is under their key takes a keyed hash only (`refuse_unkeyed_dedupe_hash`), since #1567 `auto_filed` (filed by Capi's own list, not by hand) only with a category and no rule (check, and the `transactions_clear_auto_filed` trigger when a category is deleted), corrections only on bank rows (`original_*` never on manual rows); since #398 a bank row's amount and date never change but back to the bank's (`transactions_bank_values_kept` trigger), so `original_*` only remain on rows corrected before; `bank_amount_cents` / `bank_booking_date` are generated stored columns (the original of a corrected row, else its own), read by every reader of bank data, with the partial index `(account_id, bank_booking_date) where not manual`; a partial index on `needs_review`. Code only: uncategorized ⇒ `needs_review`, `kind` agrees with the category.
- **`transaction_splits`** — parts of a split transaction. Unique `(transaction_id, position)` (DB). Code only: 2–20 parts, same sign as the transaction, never 0, sum = amount, the transaction's category = largest part's, its amount locked while split, a whole-transaction category ends the split.
- **`imports`** — one uploaded bank file (CIC CSV, standard CSV, or a CSV read through an import profile, #431) one account's share of the spreadsheet history, or one read of a bank connection (`bank_connection`, #1313: its period is the days read, always there, check `imports_connection_days`). `profile_id` only on `csv_profile` imports (check `imports_profile_source`), set to null when the profile is deleted. `preview` jsonb while pending, null once committed (code). Accounts restrict their deletion (the account deletion deletes them first). Undoing deletes its transactions (code, plus `ON DELETE CASCADE`), after putting back as manual transactions the ones its rows absorbed on reconciliation (`transactions.absorbed_manual`: their day, typed label and own note; only on bank rows, check constraint; #371). `GET /api/imports/:id` counts beforehand the rows edited by hand and the absorbed entries (`imports/undo/`).

### Classification

- **`categories`** — slug unique (DB); kind, colour, icon (one of `CATEGORY_ICONS`, code); archived categories leave the pickers. Code only: kind frozen once used, name unique, deleting one moves its usage to a category of the same kind.
- **`deleted_default_categories`** — tombstones so the seed never re-creates a default category the owner deleted.
- **`categorization_rules`** — conditions (contains / regex, account, amount bounds) and outcome (category, whose kind it gives since #368, merchant, counterpart account). Order computed from `priority`, specificity, then `position` (creation order). Code only: counterpart only when the outcome is a transfer.

### Plans and closings

- **`budgets`** — effective-dated monthly targets per category (expense targets and planned income, #315): first of month and target > 0 (DB), unique `(category_id, effective_from)` (DB). Code only: no transfer category, income lines never `tracked`.
- **`bank_connections`** and **`bank_connection_accounts`** (private, #1312) — a consent to read bank accounts through a provider, and each account it opens with the Capi account it feeds (`account_id`, cleared with the account): references encrypted with the server's key, a consent and its end present unless `pending` (DB), one feed per account (DB unique), only an account that takes imports, in euros (trigger, check). [bank connections](../domain/bank-connections.md).
- **`category_shares`** (private, #1879) — a category whose expenses are always shared with a contact: `bps` 1–10000 (their part of that category), `starts_on` a first of month, unique per category and contact. DB: an expense category, none that fills a fuel pot, nobody archived, the parts of a category within the whole (deferred); goes with its category, stops when the person is archived. Makes `receivables` of `origin = category` (`category_share_id`, same contact), released with the expense's category. [usual share](../domain/usual-shares.md).
- **`contact_photos`** (private, #1227) — one photo per contact (`contact_id` unique per user, cascades with the contact): a square JPEG of at most 48 KiB, base64 under the user's key (`contact_photos_image_jpeg` while clear); in its own table so the contact lists never load it. [money owed](../domain/money-owed.md).
- **`user_photos`** (private, #1580) — the account's own photo, one per user (`user_id` unique, cascades with the user): the same square JPEG of at most 48 KiB, base64 under the user's key (`user_photos_image_jpeg` while clear); in its own table so no read of the account loads it. [auth and sessions](../domain/auth-and-sessions.md#the-accounts-photo-1580).
- **`tester_feedback`** (private, #1685) — what a tester sends the admin: kind, state, page, platform (closed lists, DB), text and picture encrypted with the server's keys (DB), at least one of the two (DB), a question the assistant missed in words alone (`answer`, #1715, DB), `settled_at` exactly while `done` (DB); only a tester's (trigger). The one private table with a second policy, `tester_feedback_admin`: an admin account reads, settles and deletes the rows. `users.reads_testers_since` (#1701) opens them, without names, to the owner's own account: one at most, never an admin's (DB). Deleted 90 days after being settled. [feedback](../domain/feedback.md).
- **`repayments_to_link`** (private, #1374) — the transfers « À faire » last listed as repayments to link: `transaction_id` only (unique per user, cascades with the transaction, composite key to its owner), a copy of a computed list replaced at each reading by a request that holds the user's key, so that the reminder's job counts them without a label. Never a source: nothing else reads it. [notifications](../domain/notifications.md).
- **`series_rows`** (private, #1376) — the recurring item each transaction's bank label names: `transaction_id` (unique per user) and `item_id`, both cascading, with composite keys to their owner; kept by a detection run or a series made by hand, in a request that holds the user's key, so that a job tells a series' rows without a label ([recurring](../domain/recurring.md#series-rows-kept-for-the-jobs-1376)). A row of its item's own account only (trigger `series_rows_same_account`). Never a source: with the key, a series is read from its labels.
- **`contact_charges`** (private, #1027) — a charge a contact pays every month from her own account, of which the owner owes his part: name, expense category, bill, part, day of the month, start, end, `charged_through`; its debts are « payé pour moi » rows linked by `transactions.contact_charge_id` + `contact_charge_on` (one per occurrence). [money owed](../domain/money-owed.md).
- **`fuel_shares`**, **`fuel_share_categories`**, **`cars`**, **`fuel_fill_cars`**, **`fuel_trips`**, **`fuel_months`** (private, #963) — fuel shared with a contact: one share per contact (mode `half` / `percent` / `own_car`, `contact_bps` 0–10000 set only for `percent`, start month), the expense categories filling its pot (one pot per category, expense only: triggers), its cars (name encrypted, usual driver, cost per km in tenths of a cent, wear per km in tenths of a cent 0–10000 or null, #1125), the car picked for a fill, the trips in the other's car (km 1–5000, a car of the same share), and each month written once (mode, pot, contact part; unique per share and month). « Au km » (#964, mode `per_km`): **`fuel_habits`** (habitual trips: name encrypted, who, a car of the same share, km 1–5000, times a month 0–200, toll in cents 0–100000 or null, #1125), **`fuel_trip_extras`** (a habit once more in a month, maybe in another car of the share) and **`fuel_away_months`** (a person without car that month, unique), both refused in a month already written (trigger). **`fuel_odometer_readings`** (#965: the odometer typed at a fill, one per fill, its car, its date copied from the fill by a trigger, 0–9999999 km, never lower than an earlier reading of the same car: trigger) and `fuel_shares.odometer_check` (« Vérifier au compteur »). [money owed](../domain/money-owed.md#shared-fuel-963).
- **`receivable_advances`** (private, #1038) — money in received before a shared « Prévu » charge is booked, earmarked to that charge (contact, recurring item, `due_month`, transaction or split part, `paid_on`, amount); counted like a repayment by `transaction_lines`, turned into a `receivable_payments` row when the charge's receivable is written. [money owed](../domain/money-owed.md#details).
- **`repayment_requests`** (shared, members policy, #580) — « Demander »: the creditor asks the other member of an accepted link to repay listed open, uncontested claims of theirs, at most once every 7 days per link (`created_at` forced to `now()`); the one asked only sets `notified_at`, once (trigger `repayment_requests_sides`). [money owed › Linked contacts](../domain/money-owed.md#linked-contacts-561).
- **`shared_object_keys`** (shared, members policy, #750) — a contact link's own key, one copy per member sealed to their public key (`sw:v1:`, with the key it was sealed to); the shared texts (`shared_claims.title`, `dispute_note`) are under it (`sk:v1:`, `refuse_clear_shared_text`). Goes with the link or the account. [data key › Shared objects](../domain/data-key.md#shared-objects-b6-750).
- **`friend_notices`** (shared, members policy, #580) — what one linked user did that the other is told of (link asked or accepted, invitation accepted, expense added or contested, repayment): ids only, written as the one who acted by the triggers `contact_links_notify`, `shared_claims_notify` and the invitation's acceptance; the one told only sets `notified_at`, once; a waiting duplicate is skipped (trigger `friend_notices_sides`). [notifications › Between friends](../domain/notifications.md#between-friends-580).
- **`recurring_items`** — one detected series per account + merchant key + direction. Detection columns (cadence, amount type, typical amount, confidence, last seen, next expected) are a snapshot refreshed by each run and recomputed by the list endpoint; the owner's columns (name, category, fixed cost, subscription and the owner's amount `amount_cents` (#767), cadence override, notes, status, `ended_on`, `term_months`, `renewal_kept_on`) are never touched by detection (code). `ended_on` only on `confirmed`, prepaid only on debits (DB, #367), a term only on `confirmed` (DB, #439); a subscription is a fixed cost, `amount_cents` positive and never on a prepaid item (DB, #767); leaving `confirmed` clears `ended_on` and the term (its payments unlinked). A confirmed debit of cadence `quarterly` / `yearly` is a prepaid item of term 3 / 12 (#439): its charges are `prepaid_item_id` rows, so `transaction_lines` needs no cadence rule. `transactions.series_item_id` (#938) joins by hand a bank row whose label lost its merchant to an item's series: bank rows only, of the item's own account (DB: check + trigger `transactions_series_item_same_account`).
- **`balance_snapshots`** — dated value of an account, unique per account and day (DB). Three roles: statement balances of cash accounts (anchors of the balance), the typed balances of « Solde seul » accounts (#775) and values of investment accounts. Since #366 `source` says which: `typed` for every account but crypto, `computed` for crypto (trigger `balance_snapshots_source_by_type`), one point per day written by the daily close and never edited. Since #939 `estimated`: a month end with no statement after an investment's latest real value, rewritten by `refreshEstimates` and dropped by any real value on or after its day (triggers `balance_snapshots_source_by_type`, `balance_snapshots_estimates_replaced`; [investments](../domain/investments.md#estimated-month-ends-939)). Since #370 `contributions_cents` holds typed statement figures only (a computed point's is null): the invested amount is computed on read by `investedAt`.
- **`savings_rates`** (#2001, migration `0155`) — the yearly rate of a savings account from a day on, in basis points (`bps`, 0 to 2 000: check), one per account and day (DB unique), on a `savings` account only (trigger). The interest is computed on read, never stored, and no balance or statistic reads it.
- **`envelopes`**, **`envelope_movements`**, **`envelope_split_keys`**, **`envelope_categories`**, **`envelope_offer_dismissals`** (#429, [ADR 0008](../adr/0008-envelopes.md)) — money set aside for a goal. An envelope's amount on an account is the sum of its ledger rows (`start`, `move`, `split`, `transfer`, `spend`); « libre » = balance − envelopes, computed. Never read by balances or statistics; the budget adds what an envelope paid (`spend`) to its categories' month. DB: a `split` / `spend` / `transfer` row agrees with its transaction (trigger), transfer legs balance (trigger), one envelope per attached expense or transfer, a key sums to ≤ 10 000 basis points per account (trigger), envelope categories are expense categories (triggers on both sides), and `transactions_clear_envelope_movements` deletes the rows a transaction's new kind, account, counterpart or amount forbids. The savings goals they replaced (`savings_goals`, `savings_goal_accounts`) were converted by `db:seed` in #430 and dropped by migration `0055` (#493). **`envelope_budget_lines`** (#940, migration `0103`): an envelope's optional estimate line by line (label under the user's key, icon, `amount_cents` > 0, `position`), with `envelopes.estimate_margin_bp`; while an envelope has lines, its `target_cents` is their sum plus the margin, kept so by triggers on both tables (`envelopes_target_follows_lines`, `envelope_budget_lines_set_target`). **`envelope_line_payments`** (migration `0108`): an expense marked as paid for one estimate line (one line per expense, unique `(user_id, transaction_id)`), shown as paid whether or not the envelope's money paid it; its amount is the owner's part (`transaction_lines`), never stored. DB: expenses only (`envelope_line_payments_expense_only`), and `transactions_clear_line_payments` drops the link when the transaction stops being an expense; reconciliation and import undo move it with the transaction (`transactions/reattach.ts`).
- **`dashboard_widgets`**, **`dashboard_widget_accounts`**, **`dashboard_widget_envelopes`** (#495) — the owner's dashboard: one row per element (`type` unique, `position` unique ≥ 0, `hidden`, scalar `settings`), the accounts (in their order, `position` unique per element, ≥ 0) or envelopes it shows when chosen ones are. No rows = the default layout, computed. DB: `accounts_chosen` only on the elements that show accounts, `envelopes_chosen` only on `envelopes`, a join row only while its element shows chosen ones and back to « tous » only once they are cleared (triggers), cascades from `accounts` and `envelopes`.
- **`app_settings`** — key / jsonb value; one key today (`savings.monthly_target_cents`).
- **`month_closes`** — one row per month touched by the review: ticks, notes, close time and the frozen `report` (DB: month format, closed ⇔ report ⇔ `report_version`, ticks among `recurring`, `budget`, `savings` since #367). The report is versioned (#369, R6): `upgradeReport` (`month-close/report-version.ts`) turns any stored version into the current DTO where it is read, filling what an older shape lacks (version 1 → 2: icons from the live categories, `plan: null`), never recomputing a figure.

### Crypto

- **`crypto_holdings`** — quantity of one asset in one place, per origin. Unique `(account_id, asset_id, location, origin)` (DB). `import` lines are the sum of the account's movements (derived, rewritten on commit); `sync` lines come from the chain (a cache of the last read); `manual` lines are the owner's. Code only: wallet accounts take no manual line, tokens may only touch manual lines of manual-source accounts.
- **`crypto_prices`** — last known EUR price per asset from the price API, with the 24-hour change; source `provider` only (DB), written by the feed only (row-level security: no user named, #821).
- **`crypto_manual_prices`** (#821) — a user's own EUR price typed by hand per asset, with when it was set; wins over the feed's until a newer one is fetched.
- **`crypto_price_history`** (#366) — closing EUR price per asset and Europe/Paris day (provider daily history only, DB; written by the feed only, #821), read by the daily close and the exchange history rebuild; a user's manual price fills their own days at the close, never this table.
- **`crypto_asset_aliases`** — a user's ticker → price id for tickers outside the built-in table, unique `(user_id, ticker)` (#821).
- **`crypto_wallet_keys`**, **`crypto_wallet_tokens`** — what a wallet account reads; public key unique (DB), chains not empty (DB), contract fields all or none (DB); `sync_key`, the « Synchro hors connexion » copy (#749), under the server's key only (DB).
- **`crypto_bitcoin_scans`**, **`crypto_bitcoin_scan_addresses`** — resumable scan state per key and address type; addresses are derived again, never stored.
- **`import_profiles`** (#431, [ADR 0007](../adr/0007-import-profiles.md)) — how the CSV files of one source are read: target (`cash` / `investment`), normalized header (unique with the separator, recognition key), `columns` field → header key, date layout, decimal mark, encoding, separator, investment `kind_values`. Column names only, never rows. The settings are checked against their lists, the mapping by `import_profile_columns_valid`, the kind values by `import_profile_kind_values_valid` (DB). Details: [import formats](../domain/import-formats.md).
- **`crypto_imports`**, **`crypto_movements`** — exchange exports and their signed lines, and since #373 a wallet's or manual account's observed rises and falls (`observed_in` / `observed_out`, no import); unique `(account_id, dedupe_hash)` (DB). The preview is dropped at commit like a bank import's and accounts restrict their deletion (#367). Costs are not stored: one replay over every crypto account computes them (`crypto/cost-basis.ts`); `cost_cents` and `resolution` hold only what the owner answered. **`crypto_transfer_links`** pairs the two sides of a transfer between two of the owner's accounts (one link per movement, trigger-checked kinds). Since #426 a wallet takes a Ledger Live history (`ledger_live_csv`): its lines are movements of the wallet with the SHA-256 of their transaction hash (`tx_hash_digest`, export lines only, hex, DB check `crypto_movements_tx_hash_digest`), and its observed movements are rewritten around them so they still add up to each read; trigger `crypto_imports_account_source`: an exchange's export only on an exchange account, a Ledger Live history only on a wallet.

### Securities (the lines of a PEA or a compte-titres, #413, #414, ADR 0006)

- **`securities`** — one per ISIN (format and check digit checked by `isin_is_valid`, DB), name (the first one given), optional ticker; public reference data, no amount. The API adds a new ISIN and never changes one (no `UPDATE`/`DELETE` for `capi_app`, #821).
- **`security_labels`** (#821, #822) — a user's own name for a security, unique `(user_id, security_id)`: shown on their lines and dividends, and the list of securities they know.
- **`security_prices`** — a user's exact EUR price per security and day (#821), source `manual` > `statement` > `provider` (a weaker source never replaces a stronger one: code). Unique `(user_id, security_id, day)` (DB).
- **`position_statements`**, **`position_lines`** — what a PEA or a compte-titres held on a day, as a whole (its lines and its cash), unique `(account_id, as_of)` and `(statement_id, security_id)` (DB); quantity > 0, PRU ≥ 0, cash ≥ 0 (DB); only on `POSITION_ACCOUNT_TYPES` (`brokerage`, `securities`; trigger). The account's computed values are rewritten from them in the transaction of every write.
- **`dividends`** (#414) — what a PEA (since `0156`) or a compte-titres received: day, net amount > 0 (DB), optional security (`ON DELETE SET NULL`), optional `announced_id` (#1658: the proposal it confirms, once per account, DB); only on `POSITION_ACCOUNT_TYPES` (trigger `dividends_account_type`); cascade with the account. Information only: never in a value, an invested amount or a statistic.
- **`announced_dividends`** (private, #1658, migration `0156`) — what the prices' source says a security paid per share: ex-dividend day, day paid (not before it, DB), exact amount > 0 before tax (DB), currency (three capitals, DB); unique `(user_id, security_id, ex_day)` (DB). The proposals are computed on read, never stored.
- **`dividend_refusals`** (private, #1658) — « Pas reçu »: one per account and announced dividend (DB), on an account that holds titles (same trigger); cascades with both.

### Notifications

- **`push_subscriptions`**, **`notification_preferences`**, **`notification_settings`**, **`notification_queue`** (#721, [notifications](../domain/notifications.md)) — private: a device's Web Push subscription (https endpoint, base64url keys, name 1–60, unique `(user_id, endpoint)`; deleted only on a 404 / 410 from the push service), quiet hours and daily digest (minutes 0–1439, start ≠ end, one row per user), a kind's choice (on / off, channel, reminder time and days both or neither, days 1–127, kind `^[a-z][a-z0-9_]*$`, `only_if_nothing_noted` on `note_my_day` only, #723; `remind_day_of_month` 1–28 on `close_month` / `investment_values`, `stale_after_days` 7–60 on `statement_to_import`, `min_count` 1–99 on `to_review`, `last_occurrence` 1–40 characters, #724; `threshold_percent` 50–99 on `budget_almost_reached`, `threshold_cents` within ±1 000 000 000 € on `month_end_below_threshold`, `delay_days` 1–60 on `envelope_due` / `expected_not_arrived`, #725; `paused` only while off, #1645), the notifications waiting to go (title 1–80, body ≤ 160, **no `€`, no figure with cents, no run of five digits**, url a path of the app, `claim_ids` the shared claims its email shows, 1–100 or null; DB checks).
- **`notification_scopes`**, **`notification_alerts`** (#725, [notifications](../domain/notifications.md#budget-balance-and-subscriptions-725)) — private: what a kind watches when the user narrowed it (one category for `budget_almost_reached` or one account for `month_end_below_threshold` per row, exactly one of the two, composite keys to the user's own category or account, `ON DELETE CASCADE`; no row = all), and what an alert already told (kind + subject, unique per user; the subject is ids, months and days only, `^[0-9a-f:-]{1,80}$`), one row while its condition holds.
- **`user_modules`** (#980, [modules](../domain/modules.md)) — private: the modules a user switched on or off (`module`, `enabled`, unique per user). No row = the module's default (`MODULES` in `@capi/shared/modules`); the users there at migration `0107` got every module on. DB: a known module and never one on with what it depends on off (deferred constraint trigger `user_modules_follow_dependencies`, the list in `module_registry()`, checked against the registry by `modules.service.spec.ts`); no row for an admin account. Read at the edges only, never by a service computing a figure (lint).
- **`native_devices`** (#1501, [the installed app](../domain/notifications.md#the-installed-app-1501)) — private: a phone the installed app runs on (the token Apple gave it, hexadecimal, 64–200; `model` `iphone` / `ipad`; `environment` `production` / `sandbox`; name 1–60; unique `(user_id, token)`; deleted only on a 410 from Apple; DB checks).
- **`web_push_keys`** (#721) — global, one row at most (`singleton`): the server's VAPID key pair when the environment gives none.

### Documents

- **`documents`** (#789, [vault](../domain/documents.md)) — private: a PDF (or a receipt's photo, #889) kept in the vault, a receipt naming its operation (`transaction_id`, `ON DELETE SET NULL`, one per operation), a cancellation proof its subscription (`recurring_item_id`, `ON DELETE SET NULL`, one per subscription, #948), its file on disk encrypted by its own key; that key wrapped by the user's data key or sealed to their public key, the title encrypted, kind / account / import / period / size in clear; 10 MB each, 1 GB per user, the same PDF once (keyed hash). `refresh_tokens.vault_open_until` says until when a session's vault is open.

### Assistants

- **`assistant_actions`** (#1058, [MCP › Journal](../domain/mcp.md)) — private: one row per write an assistant made with a token (`token_id`) or a connected app (`grant_id`), exactly one of them (composite keys on the owner, `ON DELETE CASCADE`); `subject` and `verb` (enums), `row_count`, `row_ids` (`uuid[]`, at most 500), `month` (a month review's first day only). No text column; kept 12 months.
- **`assistant_words`** (#1712, [assistant](../domain/assistant.md#the-users-own-words-1712)) — private: a word the user explained to the built-in assistant and the one thing it names, exactly one of `account_id`, `category_id`, `contact_id`, `envelope_id` (composite keys on the owner, `ON DELETE CASCADE`) or `shop`, a name (DB check). `word` and `shop` under the user's key, 60 and 255 characters at most, never blank; `word_index` its keyed hash, there with an encrypted word only; unique per user whatever its capitals.

### Access

`users` (`role`: `admin`, `user`, or `example`, the one read-only account of synthetic figures of « Voir un exemple », #1538, which nobody signs in to: trigger `users_example_account`, [example](../domain/example.md)), `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`, `webauthn_credentials`, `webauthn_challenges`, `user_identities` (#896, a linked Google account: a keyed hash of its id, [Google sign-in](../domain/auth-and-sessions.md#sign-in-with-google-896-adr-0012)), `personal_access_tokens`, `access_token_audit`, `oauth_clients`, `oauth_grants`, `oauth_authorization_codes`, `oauth_tokens`, `oauth_audit`, `invitations` (#546), `user_keys` and `user_key_wrappers` (#745, each user's data key, only wrapped: [data key](../domain/data-key.md); tokens and OAuth codes keep their own wrapped copy in `data_key`, #748), `password_sign_in_attempts` (#565, per address typed, known or not: a keyed hash, never the address; [lockout](../domain/auth-and-sessions.md)), `admin_audit` (#560, the admin's journal: ids only). Instance data, without owner: `database_accesses` (#743, the database access log: when, role, kind; read-only for `capi_app`, [privacy](../domain/privacy.md#the-operators-database-accesses-743)).

## 4. Stored, derived, or both

| Value                                 | Stored where                            | Derived from                     | Drift risk                                                                             |
| ------------------------------------- | --------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------- |
| Cash balance                          | not stored                              | bank rows + anchors              | none                                                                                   |
| Coverage (`dataUntil`)                | not stored                              | bank rows, committed imports     | none                                                                                   |
| Exchange holdings (`origin = import`) | `crypto_holdings`                       | `crypto_movements`               | rewritten on every commit; safe as long as nothing else writes them                    |
| Withdrawal cost                       | `crypto_movements.cost_cents`           | holdings replay                  | same                                                                                   |
| Wallet holdings (`origin = sync`)     | `crypto_holdings`                       | the chain                        | a cache by nature: keep                                                                |
| Crypto value per day                  | `balance_snapshots` (`computed`)        | holdings × that day's close      | stored by the daily close (#366); past prices kept in `crypto_price_history`           |
| PEA value per day                     | `balance_snapshots` (`computed`)        | lines × that day's latest price  | rewritten by `revalue` in every positions write (ADR 0006); a typed value wins its day |
| Crypto invested per day               | `balance_snapshots.contributions_cents` | holdings' cost, linked movements | **overwrites typed values** (#358), shares a column with typed statement figures       |
| Recurring stats                       | `recurring_items`                       | transactions                     | recomputed on read anyway; the stored copy feeds the forecast and the month close      |
| Transaction category of a split       | `transactions.category_id`              | largest part                     | kept by the split writer                                                               |
| Month report                          | `month_closes.report`                   | everything                       | intended: frozen on purpose                                                            |

## 5. Query plans

Measured on the ×20 synthetic copy (15 300 transactions, 8 accounts), `EXPLAIN (ANALYZE)`:

| Read                                                                               | Plan                                                                                                | Time                                                |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Opérations, one month, newest first, 50 rows                                       | index scan backward on `booking_date`                                                               | 1.7 ms                                              |
| Spending per category for a month (`transaction_lines`)                            | index scan on `booking_date` + splits                                                               | 0.2 ms                                              |
| Spending per month and category over 12 months                                     | index scan on `booking_date`                                                                        | 1.6 ms                                              |
| Balance anchors (`max(coalesce(original_booking_date, booking_date))` per account) | **seq scan** of every transaction                                                                   | 18 ms                                               |
| Coverage `dataUntil` (bank rows)                                                   | **seq scan**                                                                                        | 5.4 ms                                              |
| Dedupe range of one account (bank date between)                                    | bitmap on `(account_id, booking_date)` then **filters 11 085 of 11 160 rows** on the coalesced date | 5.9 ms                                              |
| Review queue count (`needs_review`)                                                | **seq scan** for 7 rows                                                                             | 3.1 ms                                              |
| Label search (`ilike`)                                                             | index scan on date, filter                                                                          | 0.2 ms (frequent word); a rare word scans the table |
| Transfer matching (opposite amounts, ±3 days)                                      | seq scan of one side                                                                                | 3.0 ms                                              |

After #367 (same ×20 copy, `0039` applied, before = the `coalesce` form on the same data):

| Read                                                                | Plan after                                                                   | Before → after |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------- |
| Balance anchors (latest bank day per account, then that day's rows) | one backward read of `(account_id, bank_booking_date) where not manual` each | 25.1 → 0.9 ms  |
| Dedupe range of one account (bank date between)                     | index scan on `(account_id, bank_booking_date)`, 48 rows read                | 5.6 → 0.2 ms   |
| Continuity: latest bank day before a file                           | index scan backward, `limit 1`                                               | 7.3 → 0.16 ms  |

Nothing is slow at the owner's scale (a few thousand rows a year). Two patterns will grow with the history: every read of **bank** values goes through `coalesce(original_*, …)`, which no index serves (balances, coverage, dedupe, month-close gaps), and boolean filters such as the review queue have no partial index.

## 6. Findings, ranked by impact

Impact: **C** correctness, **S** simplicity, **F** upcoming features, **P** performance. Each finding points to the refactor of ADR 0005 that answers it, or says why nothing should change.

1. **The kind has two sources, and two rules after #357.** (C, F) `transactions.kind` can disagree with its category's kind: rules can override it (`categorization_rules.kind`), the editor's « Type » sets it independently, the spreadsheet import takes it from `Groupe`. Budgets and spending then drop « income filed in an expense category » silently. #357 makes a split part's kind follow its category while an unsplit row keeps its own kind: the same transaction counts differently once split in one part. #359 (the owner's part net of what others owe) builds on these lines. In the demo data the 6 rules with a kind override all repeat their category's kind. → **R1** (done in #368).
2. **« Invested » has five sources and one overloaded column.** (C, F) Typed contributions on snapshots, transfers linked to the account, holdings' `invested_cents`, withdrawals' `cost_cents`, and the #358 base on the account. For crypto, every valuation writes the computed cost into `balance_snapshots.contributions_cents`, the column the owner types statement figures into, so a typed value lasts one day (#358). #360 asks for one figure per account. → **R2**.
3. **The same fact is stored two or three times without a constraint.** (C) `manual` ⇔ `import_id is null` ⇔ hash `manual:…`; counterpart only on transfers; prepaid link only on expenses; corrections only on bank rows; `ended_on` only on confirmed items; goal manual amount iff manual source; crypto sync columns only on crypto accounts; `month_closes.acknowledged` values. All hold in the demo data, all rely on every write path remembering them. → **R3**, done in #367.
4. **Bank values are read through a `coalesce`.** (S, P) The bank's amount and date of a corrected row live in `original_*` only when they differ, so balances, coverage, dedupe, continuity and the month-close gaps all go through `bankAmountCents` / `bankBookingDate`: easy to forget (a read of `booking_date` silently takes the corrected date) and unusable by indexes (§ 5). → **R4**, done in #367.
5. **Undoing an import deletes the owner's edits on its rows.** (C) `DELETE /api/imports/:id` removes the transactions it wrote, with their category, note, splits, corrections, links, and the manual entries they had absorbed by reconciliation. A re-import brings the bank rows back, not the edits. → **R5**, done in #371: the edits are counted and shown before the undo, the absorbed entries come back.
6. **The frozen month report has no version.** (S, F) Compatibility is patched where it is read (`withIcons`, `plan ?? null`); #357 and #359 change what totals mean, and months closed before must keep theirs. → **R6**, done in #369 (`report_version`, `upgradeReport`).
7. **Time stamps mix two types.** (S) 29 `timestamp` columns without time zone (every `created_at` / `updated_at`, `archived_at`, `closed_at`, `committed_at`, all auth expiries) and 10 `timestamptz` (crypto). Instants without a zone depend on the session's `TimeZone`. `updated_at` is maintained only by Drizzle's `$onUpdate`, which raw `sql` updates skip, yet it is read as data: a manual crypto account's « dernière modification » is `max(crypto_holdings.updated_at)`. → **R7**, done in #367.
8. **Account polymorphism.** (S, F) Four crypto columns on `accounts` (#358 adds two). They are guarded by checks, every foreign key in the model points at `accounts`, and every page lists accounts of all types together: one table per type would turn ~15 foreign keys polymorphic for no gain. Keep one table; make the #358 base generic (R2) and guard the per-type columns (R3).
9. **Transfers are linked to an account, not to the other row.** (S) The two sides of a cash transfer each name the other account, with no reference to each other; the pair is found again by amount and date when needed. A pair table does not fit: transfers to investment accounts have one side only (those accounts have no transactions; 29 of the demo's 59 linked transfer rows go to a PEA or a crypto exchange, the other 30 are 15 checking ↔ Livret A pairs). Keep `counterpart_account_id`; an optional `counterpart_transaction_id` can come when a feature needs the pair (editing one side, the forecast of a pending transfer). No refactor now.
10. **Optional splits read through a view, or a table of lines?** (S, F) With #357 the view gives each line its kind; #359 needs the owner's part per line (a share owed on a split expense must say which part it reduces). A primary `transaction_lines` table (every transaction has at least one line) would give every line a stable id, but every categorizing write path (rules apply, PATCH, bulk update, import commit, reconciliation, manual entries, history import, demo, category deletion) would have to write it, for ~1 split in 765 rows in the demo. Keep the view as the single read model, defined in one place. → **R8** (the view as the contract, receivables naming a part when the expense is split).
11. **Two import pipelines.** (S) `imports` and `crypto_imports` have the same life cycle (pending preview, commit, undo) but different targets (transactions vs movements), dedupe and period types (dates vs instants). Merging them would add a type switch to every column. Keep two; align the details: the crypto preview is kept after commit while the bank one is cleared, and accounts cascade to `crypto_imports` but restrict on `imports`. Folded into R3, done in #367.
12. **Recurring items mix detected stats and the owner's decisions in one row.** (S) The detector refreshes its columns and never touches the owner's; the list endpoint recomputes the stats anyway. It works and the split is documented; #359 adds the share columns as owner columns. No refactor; R3 adds the missing checks.
13. **Rules, budgets, categories.** (S) `position` is only the creation order now (#299) and duplicates `created_at`; harmless, left as is. Budgets' effective dating works well and is the model to copy (R2's dated base). `deleted_default_categories` is a small, clear tombstone table: keep. Months are `varchar` `YYYY-MM` in `month_closes` and first-of-month `date` in `budgets`: two spellings of one notion, not worth a migration; new tables use `date` first of month.
14. **Indexes.** (P) Fine at today's scale (§ 5). R4 makes bank-date reads indexable; a partial index on `needs_review` costs nothing. A trigram index for the label search is not needed yet.
15. **Single user.** Finance tables have no `user_id`, on purpose: there is one owner, sign-up closes after the first account, and every query would otherwise carry a filter that is always the same. Multi-user is out of scope (#362); adding it later would mean a `user_id` on the roots (`accounts`, `categories`, `categorization_rules`, `budgets`, `envelopes`, `month_closes`, `app_settings`, `crypto_asset_aliases`) and row-level security. Recorded in ADR 0005.

## 7. Several users (ADR 0009, planned)

Finding 15 no longer holds: the owner chose real users in one instance (#538, 2026-11-26). [ADR 0009](../adr/0009-several-users.md) is the target. Done: the owner column and the per-user unique keys (#555, migration `0058`), the composite keys (migration `0059`, 18 parents, 57 links), the request scope and row-level security (#557, migration `0060`, the API as `capi_app`); the rest is planned.

- **Owner on every private row**: `user_id uuid NOT NULL DEFAULT app_user_id() REFERENCES users ON DELETE CASCADE` on the 13 root and 24 child tables (list in the ADR), `UNIQUE (id, user_id)` on every parent and composite foreign keys between private tables, so a link never crosses owners (#555).
- **Per-user unique keys**: `(user_id, slug)` for `categories` and `deleted_default_categories`, `(user_id, key)` for `app_settings`, `(user_id, coalesce(name_index, lower(name)))` for `contacts` (the name's keyed hash once it is under the user's key, #746), `(account_id, coalesce(merchant_key_index, merchant_key), direction)` for `recurring_items` (#839), `(user_id, month)` for `month_closes`, `(user_id, type)` and `(user_id, position)` for `dashboard_widgets`, `(user_id, delimiter, headers)` for `import_profiles`, `(user_id, public_key)` for `crypto_wallet_keys` (#555).
- **Row-level security** on every private table (`user_id = app_user_id()`, `FORCE`), the API connected as `capi_app` (not the owner, no `BYPASSRLS`), `transaction_lines` with `security_invoker` (#557).
- **No private row for an admin** (#704): the statement trigger `<table>_not_for_admins` on every private table, `users_admin_holds_no_data` on `users` (migration `0071`).
- **Global**: `crypto_prices`, `crypto_price_history` (read by all, written by the feed only: row-level security with no user named), `securities` (read by all, only added to). Their writes never come from one user's request (#821). **Identity** (already per user, outside RLS): `users` and the session, passkey, token and OAuth tables, and the testers' counters `usage_days` / `usage_blocks` / `usage_counts` (#1523, read by the admin; the last has no user at all), and the admin's messages `announcements` / `announcement_people` / `announcement_views` (#1850: a kind, an audience, days, who was shown it; words only for a written one, a named list only for `away` and `picked`, 90 days at most, never an admin, all DB) with `stopped_invites` (#1866: what the admin switched off; [announcements](../domain/announcements.md)).
- **Shared tables** (#561): `user_connections` and one table per shared object with its members, read through a membership policy, each member writing only the rows that come from their own data.

## Database conventions

Moved word for word from `CLAUDE.md` by #626, which keeps a one-line summary of each and links here.

**Database**: `DatabaseService` exposes `db` (a Drizzle `PostgresJsDatabase`). All tables extend `coreColumns` from `apps/api/src/database/schema/core.schema.ts`, which adds `id` (UUID PK), `createdAt` and `updatedAt`. **Instants are `timestamptz`** (`timestamp(..., { withTimezone: true })`), never `timestamp` without time zone, and `updated_at` is kept by the database: the `set_updated_at()` trigger (migration `0039`) moves it on every update that does not set it itself, raw SQL included; a migration creating a table adds its `<table>_set_updated_at` trigger (`database/schema/constraints.spec.ts` fails otherwise, and when a `timestamp` without time zone appears). **The database enforces what the services guarantee** (#367, ADR 0005 R3): check constraints on `transactions` (`manual` ⇔ no `import_id` ⇔ `manual:` hash, counterpart only on transfers, prepaid link only on expenses, corrections only on bank rows), `recurring_items` (`ended_on` on confirmed items only, so leaving `confirmed` clears it; a term on debits only), `accounts` (sync times on crypto accounts only), `month_closes` (ticks among `recurring`, `budget`, `savings`), `balance_snapshots` (#366: `computed` on crypto accounts, and on a PEA from its first position statement (ADR 0006), `typed` on every other, a trigger since it reads the account's type); one spec each in `constraints.spec.ts`. A write path that changes a row's kind or status clears what the new value forbids. Spec fixtures that insert bank rows by hand give them an import with `bankRows(tx, rows)` (`transactions/testing/bank-rows.ts`). Export every schema from `apps/api/src/database/schema/index.ts` and import from there. Money columns are integer cents and transaction dates are `date` columns (see Domain rules). The consolidation proposed by #362 is [ADR 0005](../adr/0005-data-model-consolidation.md). **Encrypted columns** (#569): the most sensitive text columns are `encryptedText()` / `encryptedStringList()` (`database/schema/encrypted.ts`), encrypted by the API with `DATA_ENCRYPTION_KEYS`; Postgres holds `enc:v1:…` only (a `<table>_<column>_encrypted` check, added `NOT VALID` and validated by the sweep in `migrate.ts`), so they are never compared, sorted or searched in SQL; `crypto_wallet_keys.public_key_hash` (a keyed hash) keeps a key unique per user. List and rules: [privacy](../domain/privacy.md).
