# Phone app: Documents importés, Ranger

What another app shares with Capi (#1640), from the iPhone's share sheet to its place. Parts in `src/filing/`; the rules are `@capi/shared/document-filing` (where a document may go, the first guess, what is still lacking, what « Terminer » does with each) and `@capi/shared/csv-rows` (an export's first operations). Reading one (`document-look`) and « Terminer » (`document-finish`) are shared too. Epic #1651: the web's version is [« Documents importés », then « Ranger »](../imports.md#documents-importés-then-ranger-1647), what comes after « Terminer » is [« La suite »](statements.md#la-suite-1648) (#1648), the preview of a statement #1649.

## Documents importés

`app/importes.tsx`, over the whole app. The owner, 2026-12-29: « tu peux partager le fichier si c'est un PDF directement dans Capi », then « je vois la liste des documents importés […] et du coup, je peux ranger les documents là où je veux ».

- **Several shares, one list**: he shares one, goes back to the bank's app, shares another, and both are there, as Claude does with pictures. One card each: a PDF's first page, an export's green table, its name, a cross. The same file shared twice is there once.
- **No way back, no tab bar** (« j'ai juste annulé l'import ou ajouter un autre truc et continuer »): « Ajouter » (the phone's file picker), « Continuer », « Annuler l'import », which asks first. Left by closing Capi, it is there again at the next opening.
- **When it opens** (`nav/way-to-arrival.ts`): Capi open, closed or locked. A half panel open is closed first, which asks when something was typed in it. Signed out, during the welcome or with the data locked, the files wait.
- **How**: `CFBundleDocumentTypes` of `app.json`, nothing else to sign. The iPhone copies the file to `Documents/Inbox`, which iCloud backs up: `shared-files.ts` moves it at once to the cache, in the user's own folder: it is still there if the iPhone closes Capi between two shares, and nobody else who signs in on the phone sees it. Those filed are erased at the next opening. The address the iPhone opens Capi with is no page (`app/+native-intent.ts`); `nav/SharedFiles.tsx` looks in the folder instead, so no file of several is missed.
- **In Expo Go**, which the share sheet never offers, Relevés has « Essayer le partage » (`TryShare`): the files picked arrive as if they had been shared, to try a pull request. The installed app does not show it.

## Ranger

`(menu)/filing/index.tsx`: one document a screen, the tab bar back, a segment bar on top.

- **As it is** (`DocumentPreview`): a PDF's first page on pale blue, whole behind its key (`filing/page.tsx`); an export is never drawn as a page but as its count, its month and its first operations. A pill says what Capi recognised: « Relevé CIC », « Fiche de paie ».
- **Four tiles** (`PlaceTiles`): Relevé, Paie, Justificatif, Autre. What Capi recognised is chosen already; otherwise « C'est quoi ? », and « Suivant » waits. An export has no tiles, it can only be a statement. Without the vault (its module off), only what Capi reads can be filed.
- **What goes with it** (`PlaceRows`): the account (« Quel compte ? » when nothing says it, one row per account of a statement of several), a payslip's month and employer, the receipt's operation (`/justificatif`, below).
- **The receipt's operation** (the owner, 2026-12-29: « faudrait pouvoir filtrer »): « Même montant » first, the operations of the total the receipt prints, from 31 days before its day to 62 after (`samePayment`; `POST /imports/identify` reads the total and the day as `receipt`, never a guess: no line says a total, no amount). Then the expenses by day. One field for a name or an amount (« 15, » is 15,00 to 15,99, `typedSearch`; accents and case don't matter), and three pills, Mois, Catégorie and Compte, whose choices are the panel's second page. Rules in `@capi/shared/receipt-operation`, screen parts in `filing/find-operation.ts` and `FilterPills`.
- **« Terminer »** (`finish.ts`) sends everything at once, in order, nothing before: a receipt, a payslip or another paper goes to the vault, which needs no opening to receive; then [« La suite »](statements.md#la-suite-1648) opens: a step ticked for each of those, one to do for each statement and each payslip Capi reads, nothing written before « Valider » or « Ajouter ». With nothing to do, or one statement alone, no list. One that fails stops there: those sent are gone from the list, it is shown again with those that follow.
- **What cannot be opened** (a PDF locked by a password, a file too large): said on the document, « Retirer ce document » or « Passer »; it stays for later. `POST /imports/identify` says `locked`.
- **Many at once**: the API reads ten files a minute; the next ones wait their turn with a wheel, never an error.
- **Left halfway** (`progress.ts`): « À faire » shows « Documents à ranger » first, with their count, and comes back to the same document with what was said. What is kept on the phone is ids and months only, beside the files.
