import { keyOf } from '#/lib/phone-folders'
import { goToFiling } from './leave'
import { carrySeen } from './look'
import type { Added } from './look'
import { moveProgress } from './progress'
import { addGathered, gatheredCount } from './shared-files'

/**
 * « Ranger » in the assistant (#1676): the files go where one shared from
 * another app does. One alone has no list to go through; several, or others
 * waiting, open « Documents importés » (`SharedFiles`).
 */
export async function fileGiven(
  userId: string,
  files: readonly Added[],
  payslips: boolean,
) {
  // The list would open at the first one, the others still on their way.
  moveProgress({ stage: 'filing', at: 0 })
  const moved = await addGathered(
    userId,
    files.map(({ file }) => file),
  )
  moved.forEach((file, at) =>
    carrySeen(files[at], { key: keyOf(file), file }, payslips),
  )
  const alone = gatheredCount() === 1
  moveProgress({ stage: alone ? 'filing' : 'arrival', at: 0 })
  if (alone) goToFiling()
}
