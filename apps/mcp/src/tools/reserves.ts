import type { ReserveDto, ReservesDto } from '../api/types.js'
import { euros, frenchDate, frenchMonth } from '../format.js'

/**
 * « Réserves » (#996, #1571): the savings plan as `GET /api/reserves` gives
 * it. Every figure is the API's: nothing is summed or divided here.
 */

const MONTHLY_SOURCES: Record<
  NonNullable<ReservesDto['monthlySource']>,
  string
> = {
  target: 'la cible fixée par le propriétaire',
  lastMonth: 'ce qui a été mis de côté le dernier mois complet',
  average: "l'épargne moyenne des derniers mois complets",
}

function shareText(reserve: ReserveDto): string {
  if (reserve.monthlyCents === null) return 'sans part à elle'
  const whose = reserve.shareIsOwn
    ? 'fixée par le propriétaire'
    : "par défaut, d'après son échéance"
  return `part ${euros(reserve.monthlyCents)} / mois (${whose})`
}

function fullText(reserve: ReserveDto): string {
  if (reserve.monthsToFull === 0) return 'pleine'
  if (reserve.fullMonth === null) {
    return reserve.targetCents === null
      ? 'sans montant visé'
      : 'jamais pleine à ce rythme'
  }
  return `pleine en ${frenchMonth(reserve.fullMonth)} (dans ${reserve.monthsToFull} mois)`
}

function reserveLine(reserve: ReserveDto, cushionId: string | null): string {
  const parts = [
    reserve.targetCents === null
      ? euros(reserve.totalCents)
      : `${euros(reserve.totalCents)} sur ${euros(reserve.targetCents)}`,
    shareText(reserve),
    `reçoit ${euros(reserve.plannedCents)} le mois prochain`,
    fullText(reserve),
  ]
  if (reserve.remainingCents !== null && reserve.remainingCents > 0)
    parts.push(`il manque ${euros(reserve.remainingCents)}`)
  if (reserve.dueDate !== null)
    parts.push(
      `échéance ${frenchDate(reserve.dueDate)}${reserve.late ? ' : en retard à ce rythme' : ''}`,
    )
  const cushion =
    reserve.envelopeId === cushionId ? ' (matelas de sécurité)' : ''
  return `${reserve.rank}. ${reserve.name}${cushion} : ${parts.join(' · ')}`
}

function monthlyLine(plan: ReservesDto): string {
  if (plan.monthlyCents === null || plan.monthlySource === null)
    return 'Montant par mois : aucun (ni cible, ni mois complet positif), donc aucune date.'
  return `Montant par mois : ${euros(plan.monthlyCents)} (${MONTHLY_SOURCES[plan.monthlySource]}), dont ${euros(plan.allocatedCents)} en parts propres ; le reste remplit les réserves dans l'ordre.`
}

function cushionLine(plan: ReservesDto): string {
  const cushion = plan.reserves.find(
    (r) => r.envelopeId === plan.cushionEnvelopeId,
  )
  if (!cushion) return 'Matelas de sécurité : aucun choisi.'
  const month =
    plan.averageExpenseCents === null
      ? ''
      : ` ; un mois de dépenses vaut ${euros(plan.averageExpenseCents)} en moyenne`
  return `Matelas de sécurité : ${cushion.name}, ${euros(cushion.totalCents)}${month}.`
}

/** The plan's lines; nothing while there is no reserve. */
export function reserveLines(plan: ReservesDto | null): string[] {
  if (!plan || plan.reserves.length === 0) return []
  return [
    '',
    "Réserves (le plan d'épargne, dans son ordre ; un plan seulement, aucun argent ne bouge ; ordre, parts et matelas se changent dans l'application) :",
    monthlyLine(plan),
    ...plan.reserves.map((r) => reserveLine(r, plan.cushionEnvelopeId)),
    cushionLine(plan),
  ]
}
