// What a bank import preview says about the manual transactions of its
// period (#137, #661, #1019): why a row replaces one, which stay. Labels are
// third-party data, quoted as such.
import type { ImportDetailDto } from '../api/types.js'
import { euros, frenchDate, signedEuros, thirdParty } from '../format.js'

type Preview = NonNullable<ImportDetailDto['preview']>

type ManualMatch = Preview['rows'][number]['manualMatch']

/** Why a row replaces a captured payment (#1019), after its label. */
export function matchReason(match: NonNullable<ManualMatch>): string {
  if (match.reason === 'close') {
    return ` (montant proche : ${signedEuros(match.amountCents)} capturé)`
  }
  if (match.reason === 'foreign' && match.foreign) {
    return ` (payé en ${match.foreign.currency}, le montant en euros du relevé fait foi)`
  }
  return ''
}

/** Manual transactions no row replaces, and expected charges missing. */
export function manualLines(preview: Preview): string[] {
  const lines: string[] = []
  if (preview.unmatchedManual.length > 0) {
    lines.push(
      '',
      `${preview.unmatchedManual.length} opération(s) saisie(s) à la main sur la période ne correspondent à aucune ligne du fichier : elles restent et seront marquées à revoir.`,
    )
    const captured = preview.unmatchedManual.filter((m) => m.captured).length
    if (captured > 0) {
      lines.push(
        `Dont ${captured} paiement(s) capturé(s) au téléphone absent(s) du relevé : refusé(s) ou annulé(s) ? Rien n'est supprimé.`,
      )
    }
  }
  const missing = preview.missingExpected ?? []
  if (missing.length > 0) {
    lines.push(
      '',
      'Prélèvements prévus absents du relevé (résiliés ? à décider dans l’application avant de valider, sinon gardés et marqués à revoir) :',
      ...missing.map(
        (m) =>
          `- ${thirdParty(m.expected?.name ?? m.rawLabel)} : ${euros(-m.amountCents)} prévu le ${frenchDate(m.expected?.on ?? m.bookingDate)}`,
      ),
    )
  }
  return lines
}
