# Runbook: trying a bank connection

One reading of the owner's own CIC current account through Enable Banking, compared with a CIC export of the same days (#1311, [ADR 0014](../adr/0014-bank-connections.md)). It runs on the owner's computer, prints counts only and writes nothing to Capi.

## Before

1. On [enablebanking.com](https://enablebanking.com/), create an account, then in the control panel add an **API application**: environment **Production**, redirect URL `https://localhost/capi` (nothing has to answer there), key generated in the browser. The key file (`<application id>.pem`) downloads: keep it outside the repository, never send it to anyone.
2. On that application, **link accounts**: choose CIC and the current account only. The application becomes active, « restricted » to that account.
3. From the CIC site, download the current account's CSV export over the longest period it offers, into the repository's git-ignored `data/` folder.

## Run

```bash
pnpm --filter @capi/api bank:try -- --key ~/Downloads/<application id>.pem --csv data/<export>.csv
```

It prints an address. Open it, sign in at the bank and accept. The browser ends on a page that does not load: copy its full address and paste it in the terminal. The consent asked for lasts one day and is ended as soon as the reading is done.

## Reading the result

| Line                   | Good sign                    | Otherwise                                                           |
| ---------------------- | ---------------------------- | ------------------------------------------------------------------- |
| Days compared          | the export's whole period    | the bank gives less history than its site                           |
| Already known (exact)  | nearly all                   | the labels differ from the export's                                 |
| Probable duplicates    | few                          | the preview would ask about them, on the days already imported only |
| Would come in twice    | 0                            | **stop**: the dedupe needs work before any sync                     |
| Only in the export     | 0                            | operations the connection does not give                             |
| Unreadable             | 0                            | the reason is beside the count; the adapter needs a fix             |
| With a running balance | all, and « balances follow » | the continuity check cannot run on synced rows                      |

The second block says why the same operation looks different in the two sources, on « sure pairs » (an amount each source has exactly once): the days between the export's date and the connection's, how far the labels are, and what the comparison would give with each of the provider's dates. The date to keep is the one that is the export's « Date » on nearly every pair.

Write the counts on #1311, never a label or an amount. To stop everything, delete the application in the control panel and the key file.

`UNEXPECTED_ANSWER <field>` means the provider's answer is not shaped as documented; the field's name is safe to share.
