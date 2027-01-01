import { exampleControllerEnter, exampleControllerLeave } from '#/api'
import { setLookingAtExample } from './example'
import { queryClient } from './queries'
import { welcomeNext, welcomeReached, welcomeReachedAt } from './welcome'

/**
 * Opens the example (#1538): the API hands the pass, then everything is
 * read again, so nothing read as the user stays on the screen. The app
 * comes back on its home screen, in the blue frame.
 */
export async function seeExample(): Promise<void> {
  await exampleControllerEnter<true>()
  setLookingAtExample(true)
  await queryClient.resetQueries()
}

/** « Mettre mes chiffres »: the user's own account again, on the welcome. */
export async function leaveExample(): Promise<void> {
  await exampleControllerLeave<true>().catch(() => undefined)
  setLookingAtExample(false)
  if (!welcomeReachedAt()) welcomeReached('needs')
  welcomeNext()
  await queryClient.resetQueries()
}
