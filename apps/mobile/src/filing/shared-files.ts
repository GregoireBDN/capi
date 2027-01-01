import { Directory, File, Paths } from 'expo-file-system'
import { useSyncExternalStore } from 'react'
import { forgetHanded, handedFiles } from './handed'
import {
  eraseKept,
  filesOf,
  keptIn,
  keyOf,
  moveInto,
  userFolder,
} from '#/lib/phone-folders'
import type { PickedFile } from '#/lib/pick-files'

/**
 * The files another app shared with Capi (#1640), a bank's statement above
 * all, gathered until each is filed: one is shared, then another
 * from the bank's app again, and both are there (the owner, 2026-12-29:
 * « on a les deux en même temps »).
 *
 * Until iOS 26 the iPhone copied each one to `Documents/Inbox` before it
 * opened Capi, and iCloud backs that folder up; since then the file is where
 * the address Capi is opened with says (`handed.ts`, #1768). Both are read.
 * A file leaves at once for the cache, in the user's own folder, so nobody
 * else who signs in on the phone sees it. It stays there if the iPhone
 * closes Capi between two shares.
 */
const inbox = () => new Directory(Paths.document, 'Inbox')
const gatheredOf = (userId: string) =>
  new Directory(Paths.cache, 'partages', userFolder(userId))

/** The handed ones still where the iPhone left them; the others are forgotten. */
function handedLeft(): File[] {
  return handedFiles().flatMap((address) => {
    const file = new File(address)
    if (file.exists) return [file]
    forgetHanded(address)
    return []
  })
}

/** A name as it is read: an address writes « é » and a space in codes. */
function plain(name: string): string {
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

/** Whether another app's file has just come. */
export const filesCame = (): boolean =>
  filesOf(inbox()).length > 0 || handedLeft().length > 0

let gathered: readonly PickedFile[] = []
const listeners = new Set<() => void>()
function set(next: readonly PickedFile[]) {
  gathered = next
  listeners.forEach((listener) => listener())
}

/** The instant it came, from its folder's name. */
export const cameAt = (file: PickedFile): Date =>
  new Date(Number(keyOf(file).split('-')[0]) || Date.now())

/** The files gathered, the first shared first. */
export const useGathered = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => gathered,
  )

/** The files gathered before the iPhone closed Capi, in the order they came. */
export const findGathered = (userId: string) => set(keptIn(gatheredOf(userId)))

/** The same file shared again: there once. */
const same = (a: PickedFile, b: PickedFile) =>
  a.name === b.name && a.size === b.size

/** Joins the ones gathered, in place of the same one shared before. */
function join(file: PickedFile) {
  gathered.filter((other) => same(other, file)).forEach(eraseKept)
  set([...gathered.filter((other) => !same(other, file)), file])
}

/**
 * Adds what has just come to the files gathered; answers how many. One that
 * cannot be moved stays where the iPhone left it, for the next time.
 */
export async function gatherFiles(userId: string): Promise<number> {
  let count = 0
  const take = async (file: File, handed?: string) => {
    try {
      const { uri, name } = file
      const from = { uri, name: handed === undefined ? name : plain(name) }
      join(await moveInto(gatheredOf(userId), from, handed !== undefined))
      count += 1
      // Kept as a copy, it is still there: never gathered twice.
      if (handed !== undefined) forgetHanded(handed)
    } catch {
      // It waits.
    }
  }
  const came = filesOf(inbox()).sort((a, b) => a.name.localeCompare(b.name))
  for (const file of came) await take(file)
  // After the folder's: a handed one may be one of those, moved by now.
  for (const address of handedFiles()) {
    const file = new File(address)
    if (file.exists) await take(file, address)
    else forgetHanded(address)
  }
  return count
}

/** Takes a file off the ones gathered: filed, removed, or moved to be read. */
export function dropGathered(file: PickedFile) {
  eraseKept(file)
  set(gathered.filter(({ uri }) => uri !== file.uri))
}

/** « Annuler l’import »: none is kept. */
export const dropAllGathered = () => gathered.forEach(dropGathered)

/**
 * Those chosen from the phone's files join the ones gathered, under their own
 * name: the iPhone's picker hands over a copy named by a number. Answers
 * them where they are now.
 */
export async function addGathered(
  userId: string,
  files: readonly PickedFile[],
): Promise<PickedFile[]> {
  const added: PickedFile[] = []
  for (const file of files) {
    const moved = await moveInto(gatheredOf(userId), file)
    join(moved)
    added.push(moved)
  }
  return added
}

/** How many wait. */
export const gatheredCount = () => gathered.length

/** Where the filing stands, beside the files it is about. */
const progressOf = (userId: string) => new File(gatheredOf(userId), 'suite')

export function keepProgress(userId: string, text: string) {
  const folder = gatheredOf(userId)
  if (folder.exists) progressOf(userId).write(text)
}

export function keptProgress(userId: string): string | null {
  const file = progressOf(userId)
  return file.exists ? file.textSync() : null
}
