import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import type { EnvelopeDetailDto, UpdateEnvelopeDto } from '#/api/types.gen'

/** « Modifier » an envelope: everything the panel changes, saved at once. */
export interface EditorDraft {
  name: string
  icon: string
  /** `#rrggbb`, or null for the app's own. */
  color: string | null
  /** As typed; empty for no target. */
  target: string
  dueDate: string | null
  categoryIds: string[]
}

export function editorDraft(envelope: EnvelopeDetailDto): EditorDraft {
  return {
    name: envelope.name,
    icon: envelope.icon ?? 'piggy-bank',
    color: envelope.color,
    target:
      envelope.targetCents === null ? '' : centsToInput(envelope.targetCents),
    dueDate: envelope.dueDate,
    categoryIds: envelope.categoryIds,
  }
}

/** Why the draft cannot be saved, null when it can. */
export function draftError(
  draft: EditorDraft,
  itemised: boolean,
): string | null {
  if (draft.name.trim() === '') return 'Indiquez un nom.'
  if (itemised || draft.target.trim() === '') return null
  const cents = parseEurosToCents(draft.target)
  return cents === null || cents <= 0 ? 'Montant visé invalide.' : null
}

/** What « Enregistrer » sends. With an estimate, the target is its lines (#940). */
export function draftBody(
  draft: EditorDraft,
  itemised: boolean,
): UpdateEnvelopeDto {
  return {
    name: draft.name.trim(),
    icon: draft.icon,
    color: draft.color,
    ...(itemised
      ? {}
      : {
          targetCents:
            draft.target.trim() === '' ? null : parseEurosToCents(draft.target),
        }),
    dueDate: draft.dueDate,
    categoryIds: draft.categoryIds,
  }
}
