import { exampleControllerEnter, exampleControllerLeave } from '#/api'
import type { UserDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import { welcomeReached, welcomeReachedAt } from '#/lib/welcome-resume'

/**
 * « Voir un exemple » (#1538): Capi full of example figures, apart from
 * the user's own. While looking, the API answers every read from the
 * example account and refuses everything else (the example pass, a cookie
 * the API sets and clears); the pages are the usual ones, in a blue frame
 * (`components/example`). Nothing of the example is ever the user's.
 */

/** Whether the pages show the example account, not the signed-in user's. */
export function isExampleAccount(
  user: Pick<UserDto, 'role'> | null | undefined,
): boolean {
  return user?.role === 'example'
}

let looking = false

/** What a failed save says while looking; set by `useLookingAtExample`. */
export function setLookingAtExample(value: boolean): void {
  looking = value
}

export function lookingAtExample(): boolean {
  return looking
}

/**
 * Whether the signed-in layout shows the example, told before the pages
 * below read anything; in the browser only (the server renders for
 * everyone).
 */
export function useLookingAtExample(user: Pick<UserDto, 'role'>): boolean {
  const example = isExampleAccount(user)
  if (typeof window !== 'undefined') looking = example
  return example
}

/** What a touch that would change something answers. */
export const EXAMPLE_ONLY = 'C’est un exemple'

/**
 * Opens the example on the dashboard. The page is loaded again whole:
 * nothing read as the user stays on the screen, and nothing read as the
 * example stays after `leaveExample`.
 */
export async function seeExample(): Promise<void> {
  const { response } = await exampleControllerEnter({ throwOnError: false })
  if (!response?.ok) throw new Error('example')
  window.location.assign(ROUTES.dashboard)
}

/** « Mettre mes chiffres »: back to the welcome, the demo seen. */
export async function leaveExample(): Promise<void> {
  await exampleControllerLeave({ throwOnError: false })
  if (!welcomeReachedAt()) welcomeReached('needs')
  window.location.assign(ROUTES.welcome)
}
