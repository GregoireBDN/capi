/**
 * « Paiements notés » (#1249): the payments captured on the phone (#1017), read
 * by `review_queue` and taken out of the inbox by `categorize_transactions`.
 * Deleting a wrong line and placing a card on its account stay in the app.
 */
import { ApiError, type ApiClient } from '../api/client.js'
import type {
  CaptureInboxDto,
  CaptureInboxLineDto,
  ConfirmCaptureDto,
} from '../api/types.js'
import { frenchDate, signedEuros, thirdParty } from '../format.js'
import { listCategories } from './lookup.js'

/** The API takes 60 calls a minute on a route, one a line here. */
export const MAX_CONFIRMED_LINES = 50

/** The lines waiting, oldest first; only those of `month` when given. */
export async function loadCaptured(
  api: ApiClient,
  month?: string,
): Promise<CaptureInboxLineDto[]> {
  const { lines } = await api.get<CaptureInboxDto>('/api/capture')
  return month ? lines.filter((line) => line.day.startsWith(month)) : lines
}

/** What the owner should know before a line leaves the inbox. */
export function capturedNotes(line: CaptureInboxLineDto): string[] {
  return [
    line.doubt !== null
      ? `peut-être refusé (${line.doubt === 'paid_again' ? 'repayé juste après' : 'absent du relevé'}) : confirmer le garde, le supprimer se fait dans l’application`
      : null,
    line.capturedAmount !== null && line.capturedCurrency !== null
      ? `${line.capturedAmount.replace('.', ',')} ${line.capturedCurrency}, compté 0 € jusqu’au relevé`
      : null,
    line.newCard && line.card !== null
      ? `carte ${thirdParty(line.card)} sans compte choisi : confirmer ici laisse la ligne sur le compte par défaut, le compte se choisit dans l’application`
      : null,
  ].filter((note): note is string => note !== null)
}

function capturedLine(
  line: CaptureInboxLineDto,
  categories: ReadonlyMap<string, string>,
): string {
  const category =
    (line.categoryId && categories.get(line.categoryId)) ?? 'sans catégorie'
  const notes = capturedNotes(line)
  return `- ${frenchDate(line.day)} · ${signedEuros(line.amountCents)} · ${thirdParty(line.merchant)} · ${category}${notes.length > 0 ? ` (${notes.join(' ; ')})` : ''} · id ${line.id}`
}

/** The « Paiements notés » group of `review_queue`, nothing when it is empty. */
export async function capturedGroup(
  api: ApiClient,
  lines: CaptureInboxLineDto[],
  scope: string,
): Promise<string[]> {
  if (lines.length === 0) return []
  const names = new Map(
    lines.some((line) => line.categoryId !== null)
      ? (await listCategories(api)).map((c) => [c.id, c.name] as const)
      : [],
  )
  return [
    `${lines.length} paiement(s) noté(s) sur le téléphone à confirmer${scope} (categorize_transactions avec leurs ids ; sans category : gardés tels quels) :`,
    ...lines.map((line) => capturedLine(line, names)),
  ]
}

/**
 * Takes the lines out of « Paiements notés », filed in `categoryId` when given.
 * Returns the ids that had left the inbox meanwhile (404): unchanged.
 */
export async function confirmCaptured(
  api: ApiClient,
  ids: string[],
  categoryId: string | undefined,
): Promise<Set<string>> {
  const gone = new Set<string>()
  const body = { categoryId } satisfies ConfirmCaptureDto
  for (const [index, id] of ids.entries()) {
    try {
      await api.send('POST', `/api/capture/${id}/confirm`, body)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.status === 404) {
        gone.add(id)
        continue
      }
      const done = index - gone.size
      if (done === 0) throw error
      throw new ApiError(
        error.status,
        `${done} paiement(s) sur ${ids.length} sont sortis de « Paiements notés », puis : ${error.message} Rappeler l'outil avec les mêmes arguments finit les autres.`,
      )
    }
  }
  return gone
}
