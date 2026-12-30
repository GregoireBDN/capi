import type { UserDto } from '#/api/types.gen'

/**
 * « Voir un exemple » (#1538): Capi full of example figures, apart from
 * the user's own. While looking, the API answers every read from the
 * example account and refuses everything else (the example pass, a cookie
 * the API sets and clears, kept in the jar like the session's); the pages
 * are the usual ones, in a blue frame (`nav/ExampleFrame.tsx`). Entering
 * and leaving: `lib/example-visit.ts`.
 */

/** Whether the pages show the example account, not the signed-in user's. */
export const isExample = (
  user: Pick<UserDto, 'role'> | null | undefined,
): boolean => user?.role === 'example'

let looking = false

/** Set by the frame: what a failed save says, what is not even asked. */
export function setLookingAtExample(value: boolean) {
  looking = value
}

export const lookingAtExample = () => looking

/** What a touch that would change something answers. */
export const EXAMPLE_ONLY = 'C’est un exemple'
