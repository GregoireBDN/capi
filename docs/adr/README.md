# Architecture decision records

Decisions that shape the project beyond a single change. One file per decision, numbered, never rewritten once accepted: factual updates made while implementing it go in a dated **Amendments** section at the end, and a changed decision needs a new ADR that supersedes the old one.

Each ADR states its **status** (Proposed, Accepted, Superseded by NNNN), the **context**, the **decision** with the alternatives rejected and why, and its **consequences**.

| #                                                | Decision                                                           | Status   |
| ------------------------------------------------ | ------------------------------------------------------------------ | -------- |
| [0001](0001-multi-app-hosting.md)                | Multi-app hosting on a single VPS                                  | Accepted |
| [0002](0002-wallet-sync-privacy.md)              | Reading self-custody wallets from public endpoints                 | Accepted |
| [0003](0003-remote-mcp-oauth.md)                 | Remote MCP access with OAuth                                       | Accepted |
| [0004](0004-transfer-links-and-contributions.md) | Linking transfers to accounts, contributions from the links        | Accepted |
| [0005](0005-data-model-consolidation.md)         | Consolidating the data model before shared costs                   | Proposed |
| [0006](0006-security-positions.md)               | Security positions: lines, prices and value of an account          | Accepted |
| [0007](0007-import-profiles.md)                  | One standard CSV format and import profiles per source             | Accepted |
| [0008](0008-envelopes.md)                        | Envelopes: money set aside, split across accounts                  | Accepted |
| [0009](0009-several-users.md)                    | Several users in one Capi: owner on every row, RLS, sharing        | Accepted |
| [0010](0010-public-internet.md)                  | Capi on the public internet: one public host, admin on the tailnet | Accepted |
| [0011](0011-hiding-data-from-the-operator.md)    | Hiding users' data from the server's operator                      | Accepted |
| [0012](0012-sign-in-with-google.md)              | Signing in with Google, then Face ID or the password               | Accepted |
| [0013](0013-modules.md)                          | Modules: a core everyone has, modules each user switches on        | Accepted |
| [0014](0014-bank-connections.md)                 | Bank connections: one connector port, the provider swappable       | Accepted |
| [0015](0015-expo-app.md)                         | The phone app redone with Expo, on the unchanged API               | Accepted |
| [0016](0016-security-prices.md)                  | Securities' closing prices from EODHD, for one account             | Accepted |
