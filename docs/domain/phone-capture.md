# Capture from the iPhone (#1018)

The « Capi » iPhone shortcut sends what the owner pays with Apple Pay, or says to Siri, to « À confirmer » (#1017). Epic « Saisie sans effort », [study](https://claude.ai/artifact/WoQHhGxxjfC1r5gXmVSecH). Android is out of scope.

## In short

- **One shortcut, two ways in.** With an input (the Apple Pay automation's text) it sends `source: apple_pay`; run with none (Siri, the Action button, its icon) it asks « Combien, et où ? » and sends `source: dictation`.
- **One route**: `POST /api/capture/phone` (`capture/phone-capture.service.ts`), `@TokenAccess('capture')`, body `{ text, source }`. The API reads the text (`capture/capture-phrase.ts`), never with floats, and notes one line through `CaptureService.capture` with a key of its own (each call is a payment). The answer's `noted` (« 8,50 € · Café ») is French and the shortcut shows it; so are its 400 messages and, through `PhoneErrorsFilter`, a revoked or expired key's 401 (« Clé de capture refusée … »).
- **A phrase** (`readPhrase`): one amount, the rest is the merchant, first letter capitalised. `8 € café`, `café 8`, `12,5 boulangerie`, `8 € 50 au café` (8,50), `2 cafés 5 €` (the number with a currency wins), `12 dollars taxi` (USD, kept as said, 0 € until confirmed). No amount or nothing else → 400.
- **The Apple Pay text** (`readWalletText`): the amount as the phone writes it (`12,40 €`, `€12.40`, `$18.99`), the merchant and the card, one per line; no merchant reads « Apple Pay ». A first line that is not an amount alone → 400.
- **Cards** (`capture_cards`, migration 0123): which account a card pays from, the name under the user's key (compared after reading: `cardKey`, case and spaces folded). A line from a card never placed is noted on the default account and the inbox marks it `newCard`; « À confirmer » then asks the account in one tap (`AccountChoice`, current accounts, meal vouchers, gift cards), and `confirm` with `accountId` places the card: its other waiting lines move too, its next payments land there. Réglages › Saisie automatique lists the cards: move one (`PATCH /api/capture/cards/:id`, its waiting lines follow) or forget it (`DELETE`, its next payment asks again). Lines already confirmed stay where they were filed.
- **The shortcut file**: its source is `apps/web/shortcuts/capi.plist`; iOS imports only a signed file, `apps/web/public/shortcuts/Capi.shortcut`, made on a Mac with `shortcuts sign --mode anyone --input capi.plist --output Capi.shortcut` (re-sign after every change of the source). Two import questions ask, once, Capi's address (`…/api/capture/phone`) and the capture key, both shown by the key's sheet with « Installer le raccourci ».
- **The automation** can't be installed by an app: Réglages › Saisie automatique › Apple Pay shows its 4 steps (Automatisation › + › Transaction, the cards and « Exécuter immédiatement », a « Texte » with Montant, Marchand, Carte ou pass one per line, « Exécuter le raccourci » › Capi with that text).

## Limits

- Apple Pay only: not the physical card, not direct debits. The automation can time out, and it also fires on a declined payment (Apple FB14035016): the statement import shows the line that found no bank row (#1019).
- It works only when the phone reaches Capi: Tailscale today, the public address after ADR 0010. Unreachable, the shortcut stops with iOS's own error.
