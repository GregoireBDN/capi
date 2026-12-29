import { bodyFromRule } from '@capi/shared/rule-form'
import { reclassified } from '@capi/shared/rules'
import type { CategorizationRuleDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { toast, toastFailed } from '#/ui/Toast'
import {
  applyRules,
  createRule,
  deleteRule,
  preferRule,
  reorderRules,
  ruleFailure,
  rulesChanged,
  updateRule,
} from './queries'

/** What was done, then how many operations moved, when some did. */
const withCount = (done: string, updated: number) =>
  updated === 0 ? done : `${done} · ${reclassified(updated)}`

/** « Annuler »: the rules as they were, applied again. */
async function undo(restore: () => Promise<unknown>) {
  try {
    await restore()
    const updated = await applyRules()
    toast({ text: withCount('Modification annulée', updated) })
  } catch (failure) {
    toastFailed(ruleFailure(failure))
  }
}

const undoKey = (restore: () => Promise<unknown>) => ({
  label: 'Annuler',
  run: () => {
    haptic.key()
    void undo(restore)
  },
})

/**
 * Every change to the rules is applied at once to the operations there
 * (never those filed by hand, #299); the toast says how many moved and
 * offers « Annuler ».
 */
async function announce(title: string, restore: () => Promise<unknown>) {
  const updated = await applyRules()
  toast({
    text: withCount(title, updated),
    action: undoKey(restore),
  })
}

/** After a save: undone by deleting the new rule, or putting `previous` back. */
export const ruleSaved = (
  rule: CategorizationRuleDto,
  previous: CategorizationRuleDto | null,
) =>
  announce(previous ? 'Règle enregistrée' : 'Règle ajoutée', () =>
    previous
      ? updateRule(rule.id, bodyFromRule(previous))
      : deleteRule(rule.id),
  )

/** Its operations go through the other rules; undone by creating it again. */
export async function removeRule(rule: CategorizationRuleDto) {
  await deleteRule(rule.id)
  const updated = await applyRules()
  toast({
    text: withCount('Règle supprimée', updated),
    action: undoKey(() => createRule(bodyFromRule(rule))),
  })
}

/** « Faire gagner »: `rule` now wins what it shares with `over`. */
export async function prefer(
  rule: CategorizationRuleDto,
  over: CategorizationRuleDto,
) {
  await preferRule(rule.id, over.id)
  await announce(
    `« ${rule.labelPattern} » passe avant « ${over.labelPattern} »`,
    // Either priority may have moved: both are put back.
    async () => {
      await updateRule(rule.id, { priority: rule.priority })
      await updateRule(over.id, { priority: over.priority })
    },
  )
}

/** A rule dragged elsewhere: saved, applied; undone by the order before. */
export async function reorder(ids: string[], previous: string[]) {
  try {
    await reorderRules(ids)
  } catch (failure) {
    // The list as the server has it.
    rulesChanged()
    throw failure
  }
  await announce('Ordre modifié', () => reorderRules(previous))
}

/** « Réappliquer toutes les règles ». */
export async function applyAll() {
  const updated = await applyRules()
  toast({ text: reclassified(updated) })
}
