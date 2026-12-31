/**
 * « À faire » step by step (#1868), the same on the web and the phone: one
 * task in front, the next one shows by itself once it is done, « Plus tard »
 * passes it, and every task stays a tap away. Kept in the app's memory for
 * the day: what is open is always the API's list.
 */

export interface TodoRun {
  /** Today in Europe/Paris: another day starts afresh. */
  day: string
  /** Every task seen today, in order: those no longer open are done. */
  keys: readonly string[]
  /** The tasks passed with « Plus tard ». */
  passed: readonly string[]
  /** The things passed inside a task: an operation, a subscription. */
  passedItems: readonly string[]
  /** The task last shown, open or not. */
  at: string | null
}

export type StepState = 'now' | 'done' | 'open'

const newRun = (day: string): TodoRun => ({
  day,
  keys: [],
  passed: [],
  passedItems: [],
  at: null,
})

/** The run with the tasks open now: a new one goes where the list has it. */
export function runWith(
  run: TodoRun | null | undefined,
  day: string,
  open: readonly string[],
): TodoRun {
  const before = run && run.day === day ? run : newRun(day)
  const keys = [...before.keys]
  open.forEach((key, index) => {
    if (keys.includes(key)) return
    // Right after the task it follows; with none, before the first one open.
    const after = index > 0 ? keys.indexOf(open[index - 1]) : -1
    if (after >= 0) return keys.splice(after + 1, 0, key)
    const first = keys.findIndex((known) => open.includes(known))
    keys.splice(first < 0 ? keys.length : first, 0, key)
  })
  return keys.length === before.keys.length ? before : { ...before, keys }
}

/**
 * The task in front: the last one shown while it is open, else the next one
 * after it that is neither done nor passed. Null when nothing is left, or
 * only what was passed.
 */
export function stepNow(run: TodoRun, open: readonly string[]): string | null {
  const waits = (key: string) => open.includes(key) && !run.passed.includes(key)
  if (run.at !== null && waits(run.at)) return run.at
  const from = run.at === null ? 0 : run.keys.indexOf(run.at) + 1
  const round = [...run.keys.slice(from), ...run.keys.slice(0, from)]
  return round.find(waits) ?? null
}

/** How each task's disc is drawn. */
export function stepStates(
  run: TodoRun,
  open: readonly string[],
): { key: string; state: StepState }[] {
  const now = stepNow(run, open)
  return run.keys.map((key) => ({
    key,
    state: key === now ? 'now' : open.includes(key) ? 'open' : 'done',
  }))
}

/** A disc tapped: that task, even one passed before. */
export const goToStep = (run: TodoRun, key: string): TodoRun => ({
  ...run,
  at: key,
  passed: run.passed.filter((passed) => passed !== key),
})

/** The task beside the one in front, for a swipe; null at either end. */
export function stepBeside(
  run: TodoRun,
  open: readonly string[],
  by: 1 | -1,
): string | null {
  const row = run.keys.filter((key) => open.includes(key))
  const now = stepNow(run, open)
  return now === null ? null : (row[row.indexOf(now) + by] ?? null)
}

/** What a task shows first: the first of its things not passed. */
export const itemNow = <TItem extends { id: string }>(
  run: Pick<TodoRun, 'passedItems'>,
  items: readonly TItem[],
): TItem | undefined =>
  items.find(({ id }) => !run.passedItems.includes(id)) ?? items.at(0)

/**
 * « Plus tard »: the next thing of the task, else the next task. A task
 * passed whole starts again from its first thing.
 */
export function passStep(
  run: TodoRun,
  key: string,
  items: readonly { id: string }[] = [],
): TodoRun {
  const now = itemNow(run, items)
  const left = items.filter(
    ({ id }) => id !== now?.id && !run.passedItems.includes(id),
  )
  if (now && left.length > 0)
    return { ...run, at: key, passedItems: [...run.passedItems, now.id] }
  const mine = new Set(items.map(({ id }) => id))
  return {
    ...run,
    at: key,
    passed: run.passed.includes(key) ? run.passed : [...run.passed, key],
    passedItems: run.passedItems.filter((id) => !mine.has(id)),
  }
}
