import { Directory, File } from 'expo-file-system'
import { typeOfName } from './pick-files'
import type { PickedFile } from './pick-files'

/**
 * Files Capi keeps on the phone for a while, each in a folder of its own
 * where two of the same name fit, named by the instant it came.
 */

export const filesOf = (folder: Directory): File[] =>
  folder.exists ? folder.list().filter((entry) => entry instanceof File) : []

/** What tells a kept file from the others, even once Capi is updated. */
export const keyOf = ({ uri }: Pick<PickedFile, 'uri'>): string =>
  uri.split('/').at(-2) ?? uri

const picked = (file: File): PickedFile => ({
  uri: file.uri,
  name: file.name,
  type: typeOfName(file.name),
  size: file.size,
})

let moves = 0

export async function moveInto(
  folder: Directory,
  { uri, name }: Pick<PickedFile, 'uri' | 'name'>,
  /** From a place Capi may only read: a copy is kept, the file stays. */
  orCopy = false,
): Promise<PickedFile> {
  const file = new File(uri)
  const own = new Directory(folder, `${Date.now()}-${(moves += 1)}`)
  own.create({ intermediates: true })
  const kept = new File(own, name)
  try {
    await file.move(kept)
  } catch (failure) {
    if (!orCopy) throw failure
    await file.copy(kept)
  }
  return picked(kept)
}

/** The files kept in a folder, in the order they came. */
export function keptIn(folder: Directory): PickedFile[] {
  const own = folder.exists
    ? folder.list().filter((entry) => entry instanceof Directory)
    : []
  const order = (name: string) => name.split('-').map(Number)
  own.sort((a, b) => {
    const [day = 0, nth = 0] = order(a.name)
    const [otherDay = 0, otherNth = 0] = order(b.name)
    return day - otherDay || nth - otherNth
  })
  return own.flatMap(filesOf).map(picked)
}

/** Off the phone, with its folder. */
export function eraseKept({ uri }: Pick<PickedFile, 'uri'>) {
  const { parentDirectory } = new File(uri)
  if (parentDirectory.exists) parentDirectory.delete()
}

/** A picker's own copy, off the phone; one moved since is left alone. */
export function eraseCopy({ uri, file }: PickedFile) {
  // The browser build has no copy of its own.
  if (file) return
  try {
    const copy = new File(uri)
    if (copy.exists) copy.delete()
  } catch {
    // The iPhone empties its cache by itself.
  }
}

/** A folder's name for a user: nobody else who signs in looks in it. */
export const userFolder = (userId: string) => userId.replace(/[^\w-]/g, '_')
