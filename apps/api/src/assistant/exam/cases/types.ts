import type { AccountType } from '#/database/schema'
import type { IntentId } from '../../intents'
import type { Measure, Rhythm, Sorting } from '../../reading/measure'

/** What a question must be read as; what is not written must stay empty. */
export interface Said {
  /** A category, by its `slug`. */
  readonly cat?: string
  /** An account by its name, or every account of a type. */
  readonly acc?: string
  readonly type?: AccountType
  readonly who?: string
  readonly env?: string
  readonly car?: string
  /** A shop, or the words looked for. */
  readonly shop?: string
  /** The other ones, « courses et restos »; `-` before one left out. */
  readonly also?: string
  /** `2026-12`, `2026`, `2026-12-28`, `2026-07-01..2026-12-29`, `all`. */
  readonly on?: string
  /** What it is compared with, written as `on`. */
  readonly against?: string
  /** Cents. */
  readonly amount?: number
  readonly min?: number
  readonly max?: number
  readonly measure?: Measure
  readonly per?: Rhythm
  readonly by?: Sorting
  /** The words said to be left out; none is a mistake when some are. */
  readonly unused?: string
}

/** A question, the request (or those as good), and what it says. */
export type UseCase = readonly [
  ask: string,
  intent: IntentId | readonly IntentId[],
  said?: Said,
]

/** A question asked after another one. */
export type UseCaseAfter = readonly [
  before: string,
  ask: string,
  intent: IntentId | readonly IntentId[],
  said?: Said,
]
