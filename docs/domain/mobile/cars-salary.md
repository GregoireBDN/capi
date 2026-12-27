# Phone app: Voitures and Salaire

Part of the phone app's doc: [index](../mobile-app.md).

## Voitures (#1345)

`/settings/cars` (`(menu)/settings/cars.tsx`, a row of Réglages while « Essence » is on; parts in `src/cars/`). The split is the API's; what the screens say and check is `@capi/shared/fuel`, shared with the web ([the rules](../money-owed.md)).

- **The page**: who shares and the latest month's pot as a bar, the way of sharing as tiles (« Moitié », « % », « Chacun sa voiture », « Au km »; the share moves 5 % at a time between « − » and « + »), the habitual trips, « Vérifier le compteur », the cars, the categories whose expenses are fills, « Arrêter le partage ». Every change is saved where it is tapped (`change.ts`): refused, the screen goes back and a toast says why. Without a share yet, the contacts to start one with.
- **Half panels**: `/voiture` (a car: name, driver, cost and wear per km), `/trajet` (a habitual trip, the web's panel, #1269: one card says who makes it, in which car and what a km costs, a tap turns to the page that chooses them, `TripDriver`; then Nom / Distance / Péage / Fois par mois as labelled rows, the times a bold number between − and +; under them « Calculer les km » with the two addresses), `/pleins` (the fill categories), `/essence?contactId=&month=` (a month of fuel: the pot, each one's part, the fills, the km, « Un trajet de plus », « J'ai pris l'autre voiture », « Sans voiture », pages of the same panel).
- **Elsewhere**: a person's page of « Dépenses partagées » has a row per fuel month; a fill's operation panel has « Voiture » and « Compteur » (`FillRows`, saved at once, a lower odometer is refused in words).
- **Not checked on a phone** when this was written: the address suggestions (the road service is off locally).

## Salaire (#1345)

`/salary?year=` (`(menu)/salary.tsx`, parts in `src/salary/`; [the rules](../salary.md)). Information only: a payslip is never income. The cascade, the written amount, the form's checks and the vault's filing are rules shared with the web (`@capi/shared/payslip-cascade`, `amount-in-words`, `payslip-form`, `payslip-vault`).

- **The page**: the cheque's month ‹ › under the header (the latest payslip's at first; a month of another year loads that year), the month's payslip as the blue cheque with « Voir la fiche » (`PayCheque`; a month without one offers « Ajouter la fiche », before any payslip « Salaire prévu »), the years as pills, the year's net taxable over its gross (`YearBar`), the twelve months as rings with their sign, on the page itself without a card (`SalaryCalendar`, #1488), « Reçu ? » for a pay whose bank row was found, the recurring incomes in the band card of Abonnements (`Incomes`), then « Ajouter une fiche de paie » and « Salaire prévu » (the planned income's form, `/prevoir`).
- **`/fiche?id=`**, a half panel: the month's PDF (« Voir le PDF » leaves for the vault's page, or its lock; « Ajouter le PDF » reads one, refuses another month's, gives its lines to a payslip typed by hand and seals it in the vault), the cascade from the gross to the net paid (`Cascade`: the contributions fold out on their families, a family on its printed lines), the employer's part, the bank row. « Modifier » turns to the figures (`EditPage`), with « Délier le virement » and « Supprimer ».
- **`/nouvelle-fiche?month=`**, a half panel in two pages. It opens on « Lire le PDF » alone with « Saisir à la main » under it (his choice of 2026-12-25, #1284, the web's panel opens the same way; `lib/pick-files`, `POST /api/payslips/read`: the PDF fills the fields and goes straight on); typing by hand, or « Modifier » after a read, shows the fields with « Lire le PDF » on top; then what Capi checked (`CheckPage`): the notices, « Arrivé le … » to link the bank row found, « Salaire prévu » to follow the net paid, both tiles ticked at first. Nothing is written before « Ajouter »; the PDF read is then kept in the vault (best effort). A payslip among the files of Relevés opens this panel on its PDF.
- A payslip no reader knows is not handed to an assistant from the app.
