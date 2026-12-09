# Document vault (#789)

« Documents »: the PDFs the user keeps in Capi (bank statements, payslips, anything else), found again from the app, **opened only after an authentication and unreadable on the server**, the operator included (owner's ask, 2026-12-05; ADR 0011 B).

## In short

- **One file per document** under `DOCUMENTS_DIR/<user id>/<document id>` (`/data/documents`, the `documents` volume, in the image; `apps/api/data/documents`, git-ignored, locally). Named by the row's id, never by its title. Written to `<id>.part` then renamed.
- **Encryption** (`documents/document-crypto.ts`): each document has its own random **file key** (AES-256-GCM, bound to its user and id). It encrypts the file (`CAPIDOC1` + IV + ciphertext + tag) and the title (`dt:v1:`). The file key is stored only:
  - wrapped by the user's **data key** (`uk:v1:`, purpose `document`, [data key](data-key.md)), which the server holds only while a session of theirs has it;
  - or **sealed** to the user's X25519 public key (`pk:v1:`) when it is filed by a session without the data key; the next unlock wraps it by the data key.
- **Same PDF kept once**: `content_hash` is an HMAC of the content under a key derived from the data key, unique per user. Null while sealed (`documents_hash_once_wrapped`); the unlock computes it and drops a copy of a PDF already kept.
- **In clear**: kind (`bank_statement`, `payslip`, `other`, `receipt`), media type, account, import, operation, period, size, dates (ADR 0011 B keeps links and dates in clear).
- **Database rules**: 10 MB per document (`documents_size`), 1 GB per user (`documents_within_quota`, one user's writes take turns), title and key never in clear, period in order, account and import of the same owner (`ON DELETE SET NULL`), RLS `documents_owner`, none for an admin.

## Receipts (#889)

- **A receipt is a document of kind `receipt`** on one operation (`transaction_id`, composite key with `user_id`, `ON DELETE SET NULL`): deleting the operation keeps the receipt in the vault, unlinked; deleting the receipt clears the operation's paperclip. One receipt per operation (`documents_user_id_transaction_id_unique`): filing another one unlinks the first, which stays in the vault.
- **A PDF or a photo**: `media_type` is read from the file's first bytes (`documents/media-type.ts`), never from its name: `application/pdf`, or for a receipt only `image/jpeg`, `image/png`, `image/webp`, `image/heic` (kept as sent; Safari shows HEIC, and the iPhone's camera sends JPEG). Database rules: `documents_media_type`, `documents_image_is_receipt`, `documents_transaction_is_receipt`. Same 10 MB / 1 GB limits, same encryption.
- **API**: `POST /api/documents` with `kind=receipt` and `transactionId`; the same photo filed again on an operation is linked, not kept twice. `TransactionDto.receiptId` says which receipt an operation has (the link is in clear, the file is not). The editor's save takes it off with `detachReceipt: true`.
- **Screen** (« B · Sous le montant », 2026-12-07): in the transaction editor's options, under the amount, « Photo » (`<input capture="environment">`, the phone's camera app; no `getUserMedia`, so `Permissions-Policy: camera=()` stays) and « Fichier » (PDF or photo); once chosen, its tile with ✕ in their place, filed at ✓ only. A kept receipt shows a drawn ticket, blurred under a lock (never its content); a tap opens it, the vault's « Ouvrir » first when closed. Photos are read through the API client and shown as `data:` URLs (the CSP allows no `blob:` image). The row shows a violet paperclip. Documents: a « Justificatifs » folder of the year, after the payslips, each receipt its name and the day filed; filed from the editor, a receipt is named after its operation; a receipt's sheet keeps only its name and « Supprimer ».

## The lock

- **Open for one session**: `POST /api/vault/unlock` needs a fresh session (`FreshAuthGuard`: a passkey, or the password with its second step, within 5 minutes) that holds the data key (423 `Data key locked` or `No data key` otherwise). The screen never sends the user elsewhere (#789 follow-up): « Ouvrir » asks Face ID or the password when the sign-in is too old, the password alone when the session holds no key (a password sign-in opens the key and is fresh at once), then opens the vault without a second tap. A passkey sign-in made from a session that holds the key keeps it (`UserKeysService.openForPasskeySignIn`, [data key](data-key.md)), so the fresh sign-in by Face ID no longer locks the session. It sets `refresh_tokens.vault_open_until` to now + 5 minutes; every vault read pushes it back (`VaultService.use`). Copied on rotation; the database clears it when the token is revoked (`refresh_tokens_close_vault`), so sign-out closes it.
- **Closed** (423 `Vault locked`): listing, opening, renaming, moving, deleting. **Filing** needs no open vault.
- **Session only, but filing**: `@TokenAccess('none')` on the controller; `POST /api/documents` alone is `@TokenAccess('write')` (#794, the MCP's `file_document`): a token files **sealed** to the public key (`VaultService.publicKeyOnly`), even when it carries the data key, so no hash and no duplicate check until the next unlock settles it. A token never lists, opens, renames or deletes a document, nor locks or unlocks the vault (403).

## Routes

`GET /api/vault` (open or not, `keyUnlocked`, count, bytes used and allowed), `POST /api/vault/unlock`, `POST /api/vault/lock`, `GET /api/documents`, `POST /api/documents` (multipart: `file`, `kind`, `title`, optional `accountId`, `importId`, `periodStart`, `periodEnd`; answers `duplicate: true` for a PDF already kept), `GET /api/documents/:id/file` (its media type, `no-store`, `inline`), `PATCH /api/documents/:id`, `DELETE /api/documents/:id`.

## Around it

- **« Garder le PDF »** (import done screen): a PDF statement just imported goes to the vault as `bank_statement`, on its account, period and import, titled after its file; the vault need not be open (the key is sealed until the next unlock).
- **Account deletion** removes the user's folder (`DocumentStorage.removeUser`, from `UserService.remove` and the admin's delete).
- **« Télécharger mes données »** adds `documents/<day> <title>.pdf` (a receipt's photo with its own extension) when the session's vault is open; otherwise `LISEZMOI.txt` says to open it first. `tables/documents.csv` leaves out the title, the file key and the hash.
- **Backups**: the volume goes with the database's backup (Serveur project); its files are useless without each user's key.
- **Never logged**: a title, a content, a key; the service logs counts only.

## Screen

`/documents` (« Outils › Documents »), direction « B · Année par compte », chosen by the owner (2026-12-05), then « année par année, avec la barre » (2026-12-09, he found the month initials unreadable and wanted to move between years rather than scroll): closed, a lock and « Ouvrir » (`ReauthSheet` when the sign-in is too old, password only when the key is locked here); « Face ID la prochaine fois » under the open vault's bar while a passkey cannot open the key; open, a countdown (tap to close) and « Ajouter », the year in the month bar (`YearNavigator`, ‹ 2026 ›, the latest year with documents first) and below it the year's folders, one row each (an account's statements, the payslips, the receipts, the others; the owner: « juste compte courant, et après on voit les différents mois », 2026-12-09); a folder's own card opens in place, the chevron turned down, its documents listed inside it, and a second tap folds it (« A · Accordéon », 2026-12-09, no back button), on its documents under each month's name, newest first (« rangés dans des sections par mois », 2026-12-09), each its name alone on one line, smaller than the folder's row, aligned under its name, no disc repeated (a receipt also its day filed); and the space used. A row opens the document's sheet: « Voir le PDF » (inside Capi: `PdfViewer`, pages drawn by pdf.js, its worker loaded only then, no WebAssembly for the CSP; the owner wants never to leave the app, 2026-12-06), name, type, account, month, « Supprimer ».
