import { PART_ONE } from './part-one'
import { PART_TWO } from './part-two'
import type { ExamPhrase } from './types'

export type { ExamPhrase }

/**
 * The exam: never add one to the example phrases, the score would lie.
 * A wrong answer is fixed by teaching other ways of saying it.
 */
export const EXAM_PHRASES: readonly ExamPhrase[] = [...PART_ONE, ...PART_TWO]
