import type { CategoryDto } from '#/api/types.gen'
import { KIND_LABELS } from '@capi/shared/transaction-labels'
import { plural } from '@capi/shared/plural'
import type { BulkChanges } from './changes'

/** The toast of a change applied to a selection: « 3 opérations validées ». */
export function describeBulkChange(
  count: number,
  changes: BulkChanges,
  category: CategoryDto | undefined,
): string {
  const n = plural(count, 'opération', 'opérations')
  if (category)
    return `${n} ${count > 1 ? 'classées' : 'classée'} dans « ${category.name} »`
  if (changes.kind)
    return `Type « ${KIND_LABELS[changes.kind]} » appliqué à ${n}`
  if (changes.isOneOff !== undefined) {
    return changes.isOneOff
      ? `${n} ${count > 1 ? 'marquées exceptionnelles' : 'marquée exceptionnelle'}`
      : `${n} ${count > 1 ? 'ne sont plus exceptionnelles' : 'n’est plus exceptionnelle'}`
  }
  return changes.needsReview
    ? `${n} ${count > 1 ? 'remises' : 'remise'} à revoir`
    : `${n} ${count > 1 ? 'validées' : 'validée'}`
}
