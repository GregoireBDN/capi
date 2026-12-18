# ADR 0013 — Modules: a core everyone has, modules each user switches on

- **Status**: Accepted (by the owner, 2026-12-11)
- **Date**: 2026-12-11
- **Issue**: #979 (first step of the modules epic #978, milestone M21 « Modules »); plan and diagrams in the owner's page « Capi en modules »

## Context

Capi grew one feature at a time for one owner. Invited users (ADR 0009) do not all need fuel sharing, a document vault, envelopes or a crypto wallet, and a friend should start with a light app. The owner wants a **core** everyone has and **modules** each user switches on in Réglages › Modules, each explained in one sentence and one picture.

The code is already split by domain (`apps/api/src/<domain>`), but measured on `main` on 2026-12-11 (non-test sources): 26 pairs of API domains import each other, 34 pairs of web component folders do, and three features are woven into transactions themselves: subscriptions (`transactions.prepaid_item_id`, `expected_recurring_item_id`), shared expenses (`paid_by_contact_id`, receivables counted in the `transaction_lines` view) and envelopes (the transaction editor's section). The menu, the dashboard, the notifications, the month close and the MCP list every feature by hand.

What must not move: one counting rule (`transaction_lines`, ADR 0005 R8), figures that never depend on what the screen shows, a month report frozen at close, row-level security as the lock (ADR 0009).

## Decision

### 1. Switching off hides, never recomputes

A switch changes **what the user sees and is offered**, never a figure and never a row.

- **Data stays**: switching a module off deletes, archives or moves nothing; switching it on again shows everything as it was.
- **Figures never change**: balances, net worth, spending, budgets, the forecast, `transaction_lines`, frozen month reports and every statistic are identical with a module on or off. A module's existing rows keep counting where they count today (a share owed still reduces « ma part », a confirmed prepaid item still spreads, an envelope still adds to its budget line).
- **Switches are read at the edges only**: the web navigation and route guards, the API controller guard, the MCP tool list, the dashboard's card list, the editor's sections, the notification dispatch and the to-do list. A service that computes a figure never reads `user_modules`; a lint rule keeps it so once the registry exists (#980).
- Where a figure is explained, its parts stay visible without the module's controls: a « Prévu » line in the forecast, a share in a transaction's detail, an account of a module's type in Comptes and net worth.

### 2. The core

Always on, never listed in Réglages › Modules:

| Core part            | Domains today                                                                |
| -------------------- | ---------------------------------------------------------------------------- |
| Accounts             | `accounts` (every account type, balances, history)                           |
| Transactions         | `transactions`, `spending`, `coverage` (splits, transfers, manual entry)     |
| Categories and rules | `categories`                                                                 |
| Bank import          | `imports` (bank CSV and PDF, profiles, dedupe, preview)                      |
| Budget               | `budgets`                                                                    |
| Dashboard            | `dashboard` (Accueil, Mouvements, À faire)                                   |
| Savings rate         | `savings` (folded into the core: too small and too tied to stand alone)      |
| Notifications        | `notifications` (the service; each module declares its own kinds)            |
| Account and security | `auth`, `user`, `admin`, `data-export`, `legal`, `transparency`, `integrity` |

### 3. The modules

| Module (`id`)                          | What it is                                                          | Today                                       | Depends on      | New user |
| -------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------- | --------------- | -------- |
| Abonnements (`subscriptions`)          | recurring debits, prepaid items, « Prévu », cancellation proof      | `recurring`                                 | —               | on       |
| Dépenses partagées (`shared-expenses`) | who owes what, repayments, contacts, linked contacts, shared income | `owed`                                      | —               | off      |
| Enveloppes (`envelopes`)               | money set aside for a goal (ADR 0008)                               | `envelopes`                                 | —               | off      |
| Placements (`investments`)             | investment accounts, employee savings, positions                    | `investments`, `positions`                  | —               | off      |
| PEA (`pea`)                            | PEA accounts (#981)                                                 | `brokerage` accounts                        | investments     | off      |
| Assurance vie (`life-insurance`)       | life insurance contracts (#981)                                     | `life_insurance` accounts                   | investments     | off      |
| Compte-titres (`securities`)           | compte-titres (#981)                                                | `securities` accounts                       | investments     | off      |
| Crypto (`crypto`)                      | wallets, prices, exchange histories                                 | `crypto`, crypto part of `imports`          | investments     | off      |
| Documents (`documents`)                | encrypted vault, receipts, Google Drive picking                     | `documents`, `drive`                        | —               | off      |
| Salaire (`salary`)                     | payslips read line by line                                          | `payslips`, payslip reader of `imports`     | —               | off      |
| Budget partagé (`shared-budget`)       | one budget between two linked users                                 | `shared-budgets`                            | shared-expenses | off      |
| Prévision (`forecast`)                 | end-of-month forecast                                               | `forecast`                                  | —               | on       |
| Clôture du mois (`month-close`)        | frozen month report (its checks, `integrity`, stay core)            | `month-close`                               | —               | off      |
| Bilan de l'année (`year-review`)       | the year in review                                                  | `year-review`                               | —               | on       |
| Essence (`fuel`)                       | fuel of two cars shared between two people (#962)                   | to build, first module born on the registry | shared-expenses | off      |

- **Existing users** (the owner, the demo users, invited friends) get **every module on** when `user_modules` arrives (#980): nothing disappears at a deploy. A missing row means the module's default, so a module added later starts at its default for everyone.
- **New users** start with the core and the modules marked « on »; from #985 they choose at welcome (« Que veux-tu suivre ? »).
- The admin account (no finances, #704) has no modules.

### 4. Dependencies

- A **dependency** means the module cannot work without the other: shared budget and fuel need linked contacts and shares, which are shared expenses'; PEA, Assurance vie, Compte-titres and Crypto are kinds of Placements (the owner, 2026-12-12, #981, migration `0110`). It is declared once, in the module's manifest (`dependsOn`, #980).
- Switching a module **on** switches on what it depends on; switching it **off** switches off what depends on it, after a confirmation that names them. Never a module on with a dependency off: the database refuses it (a trigger on `user_modules`, its list checked against the registry by a spec, #980, ADR 0005 R3).
- **The settings show the hierarchy** (the owner, 2026-12-11): in Réglages › Modules a module that depends on another sits **under it**, as its child, greyed and unreachable while its parent is off, so the tree is read before any switch is touched. The screen is designed in #981.
- **Using another module when it is on is not a dependency**: subscriptions show the cancellation proof only when documents is on, the forecast lists « Prévu » controls only when subscriptions is on, the month close takes a module's report section only when it is on. Off, that part is hidden and its figure, if any, stays (rule 1).

### 5. What a switched-off module hides

| Surface            | Off                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Navigation         | its entries leave the bottom bar, the sidebar and Menu                                                                               |
| Web routes         | its pages redirect to Réglages › Modules, on its card                                                                                |
| API routes         | its routes answer **404** for that user (`@RequiresModule`, #980), like a row of someone else; core routes keep their fields         |
| Dashboard          | its cards are not offered and not drawn; the layout keeps their place for when it is on again                                        |
| Transaction editor | its section is not shown; what it saved on the transaction is kept and still counts                                                  |
| Réglages           | its settings sections are hidden, their values kept                                                                                  |
| Notifications      | its kinds are not sent and not listed; the user's choices for them are kept                                                          |
| À faire and offers | its to-dos and offers are not listed                                                                                                 |
| MCP                | its tools answer « module éteint, à rallumer dans Réglages › Modules » and are left out of the list where the server knows the user  |
| Jobs               | its per-user jobs stop (detection runs, wallet sync, reminders); what they made stays, a value they kept fresh shows « depuis le … » |

Global reference data (security and crypto prices) keeps refreshing: it is shared by all users and a price moving is not the switch recomputing.

A **shared object** (a linked contact, a shared budget) needs the module on for a member to act on it. For the other member nothing changes, and nothing tells them the switch is off: what they send waits, unnotified, until the module is on again.

### 6. What a switch never changes

- The data, its constraints and its row-level security. **A switch is not a security boundary**: RLS and the owned-params check (ADR 0009) stay the locks; a 404 from a switched-off module is a convenience.
- The figures (rule 1), `transaction_lines`, frozen month reports (`report_version`).
- **Data export and account deletion**: « Télécharger mes données » exports every table whatever the switches, and deleting the account deletes a switched-off module's rows like any other. Clearing one module's data is never a side effect of a switch; if ever offered, it is its own action with its own confirmation.
- Imports: a bank import never drops or alters rows because a module is off (dedupe and continuity are core).

### 7. How the code gets there (patterns, in the order of the epic)

- **One manifest per module** in `@capi/shared` (`defineModule`: id, label, one-sentence explainer, `dependsOn`, `defaultOn`, nav entries, dashboard cards, notification kinds, MCP tools), read by everything else (#980).
- **Extension points** instead of names: the transaction editor, the dashboard, the month close, notifications and the forecast take a list of contributions provided by the modules (Nest multi-providers), so the core stops importing modules (#982, code-quality epic #968).
- **In-transaction domain events** where the core calls a module today (« transactions imported » → subscription detection), synchronous and in the same database transaction so an import stays all or nothing.
- Order: this ADR → registry and switches (#980) → Réglages › Modules (#981) → the core reads the registry, first year review, forecast and salary (#982) → fuel (#962) → medium modules (#983) → subscriptions and shared expenses (#984) → choosing at welcome (#985).

### Alternatives rejected

- **True plugins** (packages loaded at runtime, their own tables and migrations): Capi is one monolith with one database and one user per row; plugins would add a loader, versioning and a migration order between packages for no user benefit.
- **Switching off recomputes without the module** (owed shares no longer reduce « ma part », prepaid items no longer spread): every figure would depend on a setting, a frozen month would disagree with a live one, and turning a switch on and off would change the past.
- **Switching off deletes the module's data**: irreversible for a click, and a shared object would vanish for the other member.
- **Feature flags per instance** (one switch for everyone): the need is per user; a friend's choice must not change the owner's app.
- **A module off answers 403**: 404 is what a user gets for anything that is not theirs, and keeps the isolation suite's single rule.

## Consequences

- Migration `user_modules` in #980 (owner column, RLS, the dependency trigger), with its spec that every module's data and figures are identical off and on, on demo data.
- The registry becomes the single list of features: the menu, the dashboard, the MCP, the notifications and the onboarding read it; adding a module touches its folder and its manifest only (open/closed).
- `docs/gdpr/register.md` gains `user_modules` (a preference, kept with the account) in #980; the export catalog test covers it.
- The Capi Skill (`skills/capi/`) says that a tool may answer « module éteint » and what to tell the user (#982, capi-mcp-outil).
- Subscriptions and shared expenses stay the hardest (#984): their columns on `transactions` and their rule in `transaction_lines` stay where they are; only their screens, to-dos and tools move behind the switch. Their jobs keep running (#984): the detection, the expected charges and a contact's monthly charges write rows that count, so stopping them would change figures (rule 1 wins over § 5).
