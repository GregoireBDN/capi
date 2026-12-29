# Getting a statement out of a bank

The owner names their bank; give a short step-by-step guide to download a statement Capi can read, then import it with [import-releve.md](import-releve.md).

## What to ask the bank for

In order of preference:

1. **CSV** (or « Excel / tableur », often a CSV): one line per transaction with date, amount (or debit and credit), label, and the balance after each line if offered. Separator and encoding do not matter: Capi recognises the CIC export, a format already mapped once in « Relevés », or the standard format `date;amount;label;balance`; anything else, Claude converts.
2. **OFX / QIF**: not read directly; Claude can convert its lines to the standard format.
3. **PDF statement**: last resort, read and converted by Claude, longer to check.

Period: from the day after the last import (`list_imports` gives it per account) to the latest booked day; one file per account.

## Banks with a guide in the app

Capi itself shows these paths, drawn step by step: « Relevés » › « Où trouver mon fichier ? ». Say so, and give the same steps. Menu names change: if they differ, follow « Other banks ».

- **BoursoBank**, two paths. On the website (the owner's own screens, 2026-12-28; the bank's help page is out of date): open the account › on « Mouvements », under « Rechercher » on the right, « Exporter les opérations » › the dates, format CSV › « Exporter ». In the app (the owner's own screens, 2026-12-28): open the account › the magnifier › under the search field, « Exporter les opérations » › choose the accounts and the period, format CSV › « Exporter ».
- **CIC**, on the website (the owner's own screens, 2026-12-29; the last button from a third-party page): menu « Situation » › « Téléchargement » › format CSV › tick one account only (a CSV holds a single account) › « Télécharger ». In the app (the owner's own screens, 2026-12-29) there is no CSV, only the monthly statement: « Plus » › « RIB/IBAN et documents » › « Extraits de comptes et documents » › tab « Extraits » › the month › the share icon at the top right, then « Enregistrer dans Fichiers » (iPhone); Capi reads this PDF. For one period, take the CSV or the PDF, not both: the second shows as probable duplicates. Capi reads this file as is.

From here on, public pages read on 2026-12-29, never tried by the owner:

- **Crédit Mutuel**, website: « Situation » › « Téléchargement » › CSV › one account, the dates › « Télécharger » (two months back at most).
- **Crédit Agricole**, website: « Documents » › « Télécharger l'historique des opérations » › the account, CSV (Excel is the default) › the dates › « Valider ».
- **BNP Paribas**, website: « Comptes et Contrats » › the arrow left of the account › « Télécharger mes opérations » › Excel (.csv) › the dates › « Suivant ».
- **Caisse d'Épargne** and **Banque Populaire**, website: « Gérer » on the account's line › « Télécharger les opérations » › Excel (.csv) › the dates, separator « ; » › « Télécharger ». No « Gérer »: their name › « Autres réglages » › « Fonctionnalités avancées ».
- **La Banque Postale**, website: « Comptes & contrats » › « Comptes bancaires » › the account › « Télécharger le détail » › « Confirmer » › « tableur CSV ».
- **LCL**, website: the account › « Exporter les opérations » › the dates, CSV › « Télécharger ».
- **N26**, website (its app gives a PDF only): the account › « Téléchargements » › under « Activité du compte », the dates, CSV › « Télécharger ».
- **Wise**, website or app: the initials › « Relevés et rapports » › « Relevés » › « Créer un relevé » › the currency, the dates (365 days at most), CSV.
- **Revolut**, app: « Comptes », the euro account › « Plus » › « Relevé » › Excel (the file is a CSV) › the dates › « Générer ». Website: « Relevé » above the operations, then the same.
- **Trade Republic**, app: the profile › « Relevés » › « Exportation de transactions » › the dates › « Créer ». Cash and securities are mixed.

Capi reads the files of BNP Paribas (separator « ; », dates as DD/MM/YYYY), LCL and Trade Republic as they are; those of La Banque Postale and Crédit Agricole once their columns are mapped on « Relevés ». Built from public descriptions, not real files: if one is « Unrecognised », convert it to the standard format. One account per file.

None was tested end to end yet: say the path may differ and ask what they see when it does.

## Other banks

Screens change too often to be written here. If web search is available, look up the bank's current procedure (« export opérations CSV » plus the bank's name) and give the steps it shows, saying they come from the bank's help pages. Otherwise ask the owner what they see (website or app, menu names) and guide them screen by screen. Most banks put it under the account's transactions page, in a « Télécharger », « Exporter » or « Export » action, website more often than app.

## The guide

Keep it to 4 to 6 numbered steps, each one action, quoting the bank's own words. When the client can show artifacts or a visual page (claude.ai), make it one short page: the steps, the format to pick, the period to choose, and « ensuite, envoie-moi le fichier ». Otherwise a plain numbered list. Never ask for or keep their bank login.
