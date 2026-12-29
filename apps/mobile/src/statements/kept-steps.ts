import type { NextStep, NextSteps } from '@capi/shared/next-steps'
import { Directory, File, Paths } from 'expo-file-system'
import {
  eraseKept,
  keptIn,
  keyOf,
  moveInto,
  userFolder,
} from '#/lib/phone-folders'
import type { PickedFile } from '#/lib/pick-files'

/**
 * « La suite » on the phone (#1648): the files of its steps and the list
 * beside them, in the user's own folder of the cache. The iPhone closes Capi
 * when it likes: the list is found again as it was left, and erased once it
 * ends.
 */
const folderOf = (userId: string) =>
  new Directory(Paths.cache, 'suite', userFolder(userId))
const listOf = (userId: string) => new File(folderOf(userId), 'etapes')

type Step = NextStep<PickedFile>
type Item = Step['item']

const holdsFile = (item: Item) => item.kind !== 'kept'
const filesIn = (list: NextSteps<PickedFile>) =>
  list.steps.flatMap(({ item }) => (holdsFile(item) ? [item.file] : []))

/** The files of the steps to come move there; one of two steps moves once. */
export async function takeFiles(
  userId: string,
  items: readonly Item[],
): Promise<Item[]> {
  const moved = new Map<string, PickedFile>()
  const taken: Item[] = []
  for (const item of items) {
    if (!holdsFile(item)) {
      taken.push(item)
      continue
    }
    const { uri } = item.file
    const file = moved.get(uri) ?? (await moveInto(folderOf(userId), item.file))
    moved.set(uri, file)
    taken.push({ ...item, file })
  }
  return taken
}

/** The list as it stands; the files no step needs any more are erased. */
export function keepSteps(userId: string, list: NextSteps<PickedFile> | null) {
  const folder = folderOf(userId)
  if (!list) {
    if (folder.exists) folder.delete()
    return
  }
  const needed = new Set(filesIn(list).map(keyOf))
  keptIn(folder)
    .filter((file) => !needed.has(keyOf(file)))
    .forEach(eraseKept)
  if (!folder.exists) folder.create({ intermediates: true })
  // The folder's address changes with each update of Capi: keys, not paths.
  const steps = list.steps.map((step) =>
    holdsFile(step.item)
      ? {
          ...step,
          item: { ...step.item, file: { key: keyOf(step.item.file) } },
        }
      : step,
  )
  listOf(userId).write(JSON.stringify({ ...list, steps }))
}

/** The list left at the last opening; a step whose file is gone is not. */
export function keptSteps(userId: string): NextSteps<PickedFile> | null {
  try {
    const file = listOf(userId)
    if (!file.exists) return null
    const { steps, chosen } = JSON.parse(file.textSync()) as {
      steps: (Omit<Step, 'item'> & {
        item: Item & { file: { key?: string } }
      })[]
      chosen: number | null
    }
    const files = new Map(
      keptIn(folderOf(userId)).map((each) => [keyOf(each), each]),
    )
    const found = steps.flatMap(({ item, ...step }): Step[] => {
      if (item.kind === 'kept') return [{ ...step, item }]
      const own = files.get(item.file.key ?? '')
      return own ? [{ ...step, item: { ...item, file: own } }] : []
    })
    return found.some(({ done }) => !done) ? { steps: found, chosen } : null
  } catch {
    // Kept by another version, or cut short: the files start again.
    return null
  }
}
