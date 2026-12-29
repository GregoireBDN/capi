import { Directory, File, Paths } from 'expo-file-system'
import { typeOfName } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'

/**
 * The files another app shared with Capi (#1640), a bank's statement above
 * all. The iPhone copies each one to `Documents/Inbox` before it opens Capi,
 * and iCloud backs that folder up: a file leaves it as soon as it is read,
 * for the cache, where it stays until the next opening (« Garder le PDF »).
 */
const inbox = () => new Directory(Paths.document, 'Inbox')
const taken = () => new Directory(Paths.cache, 'partages')

const shared = (): File[] => {
  const folder = inbox()
  if (!folder.exists) return []
  return folder.list().filter((entry) => entry instanceof File)
}

/** Whether another app's file waits to be read. */
export const filesWait = (): boolean => shared().length > 0

let taking = 0

/**
 * The files that wait, by name, out of the iPhone's folder. One that cannot
 * be moved stays there, for the next opening.
 */
export async function takeFiles(): Promise<PickedFile[]> {
  const files: PickedFile[] = []
  const waiting = shared().sort((a, b) => a.name.localeCompare(b.name))
  for (const file of waiting) {
    const { name } = file
    // A folder each: two files of the same name keep it.
    const folder = new Directory(taken(), `${Date.now()}-${(taking += 1)}`)
    try {
      folder.create({ intermediates: true })
      const kept = new File(folder, name)
      await file.move(kept)
      files.push({
        uri: kept.uri,
        name,
        type: typeOfName(name),
        size: kept.size,
      })
    } catch {
      continue
    }
  }
  return files
}

/** Forgets the files read before Capi was last closed. */
export function forgetTaken() {
  const folder = taken()
  if (folder.exists) folder.delete()
}
