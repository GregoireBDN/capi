import { BadRequestException } from '@nestjs/common'
import type {
  InsertRecurringItem,
  SelectRecurringItem,
} from '#/database/schema'
import type { RecurringStatus } from '#/database/schema/domain-enums'
import type { UpdateRecurringItemDto } from './dto/recurring.dto'
import { isRecurringIcon } from './item-icon'
import { nameColumns } from './recurring-text'

/**
 * What a PATCH of a recurring item changes (`RecurringService.update`):
 * pure rules, 400 for a change that breaks one. No I/O, no logging.
 */

export type ItemChanges = Partial<InsertRecurringItem>
type Item = Readonly<SelectRecurringItem>
type Dto = Readonly<UpdateRecurringItemDto>

/** The prepaid term the item has once `dto` applies. */
export function updatedTerm(item: Item, dto: Dto): number | null {
  return dto.termMonths === undefined ? item.termMonths : dto.termMonths
}

/**
 * 400 when a cancellation, a renewal or a prepaid term goes to an item
 * that cannot have one.
 */
export function checkUpdate(item: Item, dto: Dto): void {
  if (
    dto.endedOn !== undefined &&
    (dto.status ?? item.status) !== 'confirmed'
  ) {
    throw new BadRequestException('Only a confirmed item can be cancelled')
  }
  if (dto.keepRenewal !== undefined && updatedTerm(item, dto) === null) {
    throw new BadRequestException('Only a prepaid item has a renewal')
  }
  if (dto.termMonths != null && item.direction !== 'debit') {
    throw new BadRequestException('Only a debit can be prepaid')
  }
  if (
    dto.termMonths != null &&
    dto.status !== undefined &&
    dto.status !== 'confirmed'
  ) {
    throw new BadRequestException('Only a confirmed item can be prepaid')
  }
}

/**
 * Its status. A prepaid term belongs to a confirmed item (#439): setting
 * one confirms it, like a declaration. A cancellation and a prepaid term
 * belong to a confirmed item: one left for another status loses them
 * (`recurring_items_ended_only_confirmed`,
 * `recurring_items_term_only_confirmed`).
 */
function statusChanges(item: Item, dto: Dto): ItemChanges {
  const changes: ItemChanges = {}
  if (dto.status !== undefined) changes.status = dto.status
  if (dto.termMonths != null && dto.status === undefined) {
    changes.status = 'confirmed'
  }
  if ((changes.status ?? item.status) !== 'confirmed') {
    changes.endedOn = null
    if (item.termMonths !== null) {
      changes.termMonths = null
      changes.renewalKeptOn = null
    }
  }
  return changes
}

/**
 * Fixed cost or subscription. A subscription is a fixed cost (#767): one
 * choice in the editor, « Abonnement · Charge fixe · Variable ».
 */
function kindChanges(dto: Dto): ItemChanges {
  const changes: ItemChanges = {}
  if (dto.isFixedCost !== undefined) changes.isFixedCost = dto.isFixedCost
  if (dto.isSubscription !== undefined) {
    if (dto.isSubscription && dto.isFixedCost === false) {
      throw new BadRequestException('A subscription is a fixed cost')
    }
    changes.isSubscription = dto.isSubscription
    if (dto.isSubscription) changes.isFixedCost = true
  } else if (dto.isFixedCost === false) {
    changes.isSubscription = false
  }
  return changes
}

/** « Juste pour moi » (#1879) is an item shared with nobody. */
const NOT_SHARED = {
  shareContactId: null,
  shareBps: null,
  shareAmountCents: null,
  shareFrom: null,
  shareAppliedAt: null,
} satisfies ItemChanges

/** Its name, mark, category, cadence, notes, expected charges and cancellation. */
function fieldChanges(item: Item, dto: Dto): ItemChanges {
  const changes: ItemChanges = {}
  if (dto.name !== undefined) Object.assign(changes, nameColumns(dto.name))
  if (dto.categoryId !== undefined) changes.categoryId = dto.categoryId
  // Choosing the detected cadence clears the override.
  if (dto.cadence !== undefined) {
    changes.cadenceOverride = dto.cadence === item.cadence ? null : dto.cadence
  }
  if (dto.notes !== undefined) changes.notes = dto.notes
  if (dto.icon !== undefined) {
    if (dto.icon !== null && !isRecurringIcon(dto.icon)) {
      throw new BadRequestException('Unknown icon')
    }
    changes.icon = dto.icon
  }
  if (dto.createsExpected !== undefined) {
    changes.createsExpected = dto.createsExpected
  }
  if (dto.endedOn !== undefined) changes.endedOn = dto.endedOn
  if (dto.justForMe !== undefined) {
    changes.justForMe = dto.justForMe
    if (dto.justForMe) Object.assign(changes, NOT_SHARED)
  }
  return changes
}

/**
 * Its price per charge: the owner's amount (#767) and a credit left
 * (#914, lowering the next charges of a debit charged every period), never
 * on a prepaid item, whose price is its payment. Becoming prepaid clears
 * them.
 */
function priceChanges(
  item: Item,
  dto: Dto,
  prepaid: number | null,
): ItemChanges {
  const changes: ItemChanges = {}
  if (dto.amountCents !== undefined) {
    if (dto.amountCents !== null && prepaid !== null) {
      throw new BadRequestException('A prepaid item is priced by its payment')
    }
    changes.amountCents = dto.amountCents
  }
  if (dto.creditCents !== undefined) {
    if (
      dto.creditCents !== null &&
      (item.direction !== 'debit' || prepaid !== null)
    ) {
      throw new BadRequestException(
        'Only a debit charged every period has a credit',
      )
    }
    changes.creditCents = dto.creditCents
  }
  if (prepaid !== null) {
    changes.amountCents = null
    changes.startsOn = null
    changes.creditCents = null
  }
  return changes
}

/** The columns `dto` changes; 400 for a change that breaks a rule. */
export function updateChanges(item: Item, dto: Dto): ItemChanges {
  const changes = statusChanges(item, dto)
  const leavesConfirmed = (changes.status ?? item.status) !== 'confirmed'
  Object.assign(changes, fieldChanges(item, dto), kindChanges(dto))
  if (dto.termMonths !== undefined && !leavesConfirmed) {
    changes.termMonths = dto.termMonths
    if (dto.termMonths !== item.termMonths) changes.renewalKeptOn = null
  }
  const prepaid =
    changes.termMonths !== undefined ? changes.termMonths : item.termMonths
  return Object.assign(changes, priceChanges(item, dto, prepaid))
}

/**
 * Whether the update makes a debit series charged every quarter or year
 * prepaid (#439): once confirmed, or its cadence changed while confirmed,
 * unless the owner says otherwise in the same request.
 */
export function prepaidByCadence(
  item: Item,
  dto: Dto,
  status: RecurringStatus,
): boolean {
  const cadence = dto.cadence ?? item.cadenceOverride ?? item.cadence
  return (
    status === 'confirmed' &&
    item.termMonths === null &&
    dto.termMonths === undefined &&
    (item.status !== 'confirmed' ||
      cadence !== (item.cadenceOverride ?? item.cadence))
  )
}
