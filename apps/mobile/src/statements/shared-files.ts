import { Directory, File, Paths } from 'expo-file-system'
import { useSyncExternalStore } from 'react'
import { typeOfName } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'

/**
 * The files another app shared with Capi (#1640), a bank's statement above
 * all, gathered until the user has them read: one is shared, then another
 * from the bank's app again, and both are there (the owner, 2026-12-29:
 * « on a les deux en même temps »).
 *
 * The iPhone copies each one to `Documents/Inbox` before it opens Capi, and
 * iCloud backs that folder up: a file leaves it at once for the cache, in
 * the user's own folder, so nobody else who signs in on the phone sees it.
 * It stays there if the iPhone closes Capi between two shares.
 */
const inbox = () => new Directory(Paths.document, 'Inbox')
const gatheredOf = (userId: string) =>
  new Directory(Paths.cache, 'partages', userId.replace(/[^\w-]/g, '_'))
/** Those being read, kept for « Garder le PDF » until the next opening. */
const read = () => new Directory(Paths.cache, 'partages-lus')

const filesOf = (folder: Directory): File[] =>
  folder.exists ? folder.list().filter((entry) => entry instanceof File) : []

/** Whether another app's file has just come. */
export const filesCame = (): boolean => filesOf(inbox()).length > 0

let gathered: readonly PickedFile[] = []
const listeners = new Set<() => void>()
function set(next: readonly PickedFile[]) {
  gathered = next
  listeners.forEach((listener) => listener())
}

/** The files gathered, the first shared first. */
export const useGathered = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => gathered,
  )

const picked = (file: File): PickedFile => ({
  uri: file.uri,
  name: file.name,
  type: typeOfName(file.name),
  size: file.size,
})

let moves = 0

/** Moves a file to a folder of its own, where two of the same name fit. */
async function moveInto(folder: Directory, uri: string): Promise<PickedFile> {
  const file = new File(uri)
  const own = new Directory(folder, `${Date.now()}-${(moves += 1)}`)
  own.create({ intermediates: true })
  await file.move(new File(own, file.name))
  return picked(file)
}

/** The files gathered before the iPhone closed Capi, in the order they came. */
export function findGathered(userId: string) {
  const folder = gatheredOf(userId)
  const own = folder.exists
    ? folder.list().filter((entry) => entry instanceof Directory)
    : []
  const order = (name: string) => name.split('-').map(Number)
  own.sort((a, b) => {
    const [day = 0, nth = 0] = order(a.name)
    const [otherDay = 0, otherNth = 0] = order(b.name)
    return day - otherDay || nth - otherNth
  })
  set(own.flatMap(filesOf).map(picked))
}

/** The same file shared again: there once. */
const same = (a: PickedFile, b: PickedFile) =>
  a.name === b.name && a.size === b.size

function erase(file: PickedFile) {
  const { parentDirectory } = new File(file.uri)
  if (parentDirectory.exists) parentDirectory.delete()
}

/**
 * Adds what has just come to the files gathered; answers how many. One that
 * cannot be moved stays in the iPhone's folder, for the next opening.
 */
export async function gatherFiles(userId: string): Promise<number> {
  let count = 0
  const came = filesOf(inbox()).sort((a, b) => a.name.localeCompare(b.name))
  for (const { uri } of came) {
    try {
      const file = await moveInto(gatheredOf(userId), uri)
      gathered.filter((other) => same(other, file)).forEach(erase)
      set([...gathered.filter((other) => !same(other, file)), file])
      count += 1
    } catch {
      continue
    }
  }
  return count
}

/** Takes a file off the ones gathered. */
export function dropGathered(file: PickedFile) {
  erase(file)
  set(gathered.filter(({ uri }) => uri !== file.uri))
}

/**
 * Hands the files gathered over to `start`, which reads them; they are no
 * longer gathered once it has. One that cannot be moved stays gathered.
 */
export async function readGathered(
  start: (files: PickedFile[]) => Promise<void>,
) {
  const taken = new Set<string>()
  const files: PickedFile[] = []
  for (const { uri } of gathered) {
    try {
      files.push(await moveInto(read(), uri))
      taken.add(uri)
    } catch {
      continue
    }
  }
  await start(files)
  set(gathered.filter(({ uri }) => !taken.has(uri)))
}

/** Forgets the files read before Capi was last closed. */
export function forgetRead() {
  const folder = read()
  if (folder.exists) folder.delete()
}
