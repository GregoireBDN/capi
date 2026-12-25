import type { CategoryIcon } from '#/api/types.gen'
import type * as Kept from '@capi/shared/offline-figures'

/**
 * What Capi shows when it opens without a connection (#1295, the owner's
 * « Trois boutons, l'essentiel »): the checking accounts' balances, the
 * tracked budgets and the month's operations, as they were at `at`. Kept
 * encrypted beside the names adding needs (`lists.ts`), and forgotten with
 * them. Their shape is `@capi/shared/offline-figures`, the phone app's too.
 */
export type KeptFigures = Kept.KeptFigures<CategoryIcon>
export type KeptOperation = Kept.KeptOperation<CategoryIcon>
