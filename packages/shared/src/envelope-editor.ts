import { centsToInput, parseEurosToCents } from './amounts'

/** What the editor reads of an envelope. */
export interface EditedEnvelope {
  name: string
  icon: string | null
  color: string | null
  targetCents: number | null
  dueDate: string | null
  categoryIds: string[]
}

/** What « Enregistrer » sends: the target only when it is typed here. */
export interface EditorBody {
  name: string
  icon: string
  color: string | null
  targetCents?: number | null
  dueDate: string | null
  categoryIds: string[]
}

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

export function editorDraft(envelope: EditedEnvelope): EditorDraft {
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

/** Whether the draft differs from what the envelope holds. */
export function draftChanged(
  draft: EditorDraft,
  envelope: EditedEnvelope,
): boolean {
  return JSON.stringify(draft) !== JSON.stringify(editorDraft(envelope))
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
export function draftBody(draft: EditorDraft, itemised: boolean): EditorBody {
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
