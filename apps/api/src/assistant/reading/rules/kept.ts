import { both, either, hasAmount, never, type Rule, says, told } from './rule'

/** Done with a paper or a trip, not asked of it: « range ma facture ». */
export const FILES_IT = told(
  /\b(?:rang\w+|depos\w+|scann\w+|class\w+|stock\w+|gard\w+|archiv\w+|ajout\w+|enregistr\w+|conserv\w+|organis\w+|sais\w+|not(?:e|er|ez)|import(?:e|er|ez|ons)?|telecharg\w+|mets|met|mettre|joind\w+|voila)\b/,
)

/** What is written on a payslip, and nowhere else in Capi. */
const PAYSLIP =
  /\b(?:bulletins?|(?:fiches?|feuilles?) de (?:paie|paye|salaire)|(?:net|salaire|revenu) imposable|(?:salaires?|paie) (?:bruts?|nets?)|mon brut|a la source|taux (?:d )?(?:imposition|impots?|prelevement)|impots?\b.*\b(?:paie|salaires?)|cotisations? (?:social|salarial|patronal|retraite)\w*)\b/

const SHEET = /\b(?:bulletins?|(?:fiches?|feuilles?) de)\b/
/** « Mon salaire net a augmenté ? »: the bank's months compared. */
const MOVES = /\b(?:augment\w+|baiss\w+|evolu\w+|compar\w+)\b/

const STATEMENT = /\breleves?\b/
const PAPER =
  /\b(?:documents?|papiers?|justificatifs?|contrats?|garanties?|attestations?|quittances?|certificats?|devis|factures?|tickets? de caisse|avis d (?:imposition|echeance)|bail|baux|ordonnances?|pdf|coffre|cartes? (?:grise|vitale|d identite)|passeports?|permis de conduire|livret de famille|diplomes?|rib)\b/
const LOOKED_FOR =
  /\b(?:as tu|tu as|t as|ai je|avez vous|vous avez|cherch\w+|(?:re)?trouv\w+|montr\w+|affich\w+|voir|ou (?:est|sont|j ai mis|je trouve)|j ai (?:encore |bien |toujours )?(?:un|une|le|la|mon|ma|mes)|(?:mes|mon|combien (?:de|d)) (?:documents?|papiers?|justificatifs?|pdf|coffre)|en pdf|quels? (?:documents?|papiers?|justificatifs?|contrats?)|quelles? (?:factures?|garanties?|attestations?|quittances?))\b/
/** « Mon contrat d’assurance »: named, nothing else asked. */
const NAMED =
  /^(?:(?:et|donc) )?(?:mon|ma|mes|le|la|les|un|une) (?:\S+ )?(?:documents?|papiers?|justificatifs?|contrats?|garanties?|attestations?|quittances?|certificats?|devis|factures?|tickets? de caisse|avis|bail|ordonnances?|carte (?:grise|vitale|d identite)|passeport|permis de conduire|livret de famille|diplomes?|rib)\b(?!.*\b(?:mensuel\w*|par mois|combien)\b)/

/** « Le dernier document ajouté »: asked, not one more to file. */
const FILED_LAST =
  /\bderniere?s? (?:documents?|papiers?|justificatifs?|pdf|factures?)\b/

/** « Le bail est rangé où »: it is there, where is asked. */
const FILED_WHERE = /\bou\b.*\b(?:est|sont) range|\b(?:est|sont) range\w* ou\b/

const KM = /\b(?:km|kilometres?|kilometrages?|bornes|trajets?|roul\w+)\b/
/** « 45 km »: one to note, not one to count. */
const SAID_KM = /\b\d+ (?:km|kilometres?|bornes)\b/
/** Paid as a ticket, not shared as a tank. */
export const PAID_TRIP = says(
  /\b(?:trains?|tgv|bus|avions?|metro|tram|uber|taxis?|covoiturages?|sncf)\b/,
)
const FUEL = /\b(?:essence|carburant|gasoil|diesel|pleins?)\b/
const EACH_PART =
  /\b(?:doi[st]|devai\w+|doivent|parts?|partages?|moitie|chacun\w*|qui paie|repartition)\b/

/** « Le compteur de ma voiture », « combien de km a la Clio ». */
const ODOMETER = /\b(?:compteurs?|kilometrages?|km (?:a|au|sur))\b/
/** « Combien elle me revient au kilomètre »: its cost, on Voitures. */
const A_KM = /\b(?:au|par|du) (?:km|kilometre)\b/
/** A figure that Opérations counts over months, whatever the car. */
const OVER_MONTHS =
  /\b(?:par (?:mois|an|annee|semaine|jour|plein)|chaque (?:mois|fois)|moyen\w*|d habitude|compar\w+|(?:plus|moins|autant) qu\w*|combien de fois|derniere? (?:fois|pleins?)|pourcentage|quel mois|quand)\b/

/** What Capi keeps beside the money: payslips, papers, cars, trips. */
export const KEPT: readonly Rule[] = [
  {
    intent: 'payslips',
    when: both(
      says(PAYSLIP),
      never(FILES_IT),
      never(says(/\bpdf\b/)),
      either(says(SHEET), never(says(MOVES))),
    ),
  },
  {
    intent: 'documents',
    when: both(
      either(
        both(says(PAPER), never(says(STATEMENT))),
        both(says(STATEMENT), says(/\b(?:pdf|coffre|documents?)\b/)),
      ),
      either(
        both(
          never(FILES_IT),
          either(says(LOOKED_FOR), says(NAMED), says(STATEMENT)),
        ),
        says(FILED_LAST),
        says(FILED_WHERE),
      ),
    ),
  },
  {
    intent: 'cars',
    when: both(
      ({ isOfCars }) => isOfCars,
      never(({ envelopeId }) => envelopeId !== null),
      never(FILES_IT),
      never(told(/\b(?:j ai|on a|je (?:fais|prends|vais))\b/)),
      either(
        says(ODOMETER),
        says(A_KM),
        both(never(says(KM)), never(says(EACH_PART)), never(says(OVER_MONTHS))),
      ),
    ),
  },
  {
    intent: 'trips',
    when: both(
      either(
        both(says(KM), never(says(SAID_KM)), never(PAID_TRIP)),
        both(says(FUEL), says(EACH_PART), never(told(/^(?:partag|coup)\w*/))),
      ),
      never(FILES_IT),
      // « J’ai pris la voiture d’Alex pour un trajet »: told, to be noted.
      never(told(/\b(?:j ai|on a) (?:fait|pris)\b/)),
      // « Je dois 20 € d’essence à Léa »: money owed, to be noted.
      never(
        both(
          hasAmount,
          told(/\ba (?:paye|avance|regle)\b|\bje (?:lui |leur )?dois\b/),
        ),
      ),
    ),
  },
]
