/** The Menu's own page, the first of its stack. */
export const MENU = 'menu'

interface StackState {
  index: number
  routes: readonly { name: string }[]
}

/**
 * The Menu's stack with the Menu under its pages, or null when it is there
 * already. A page opened from another tab or from a panel lands alone in
 * the stack: nothing to go back to, and a tap on « Menu » finds no Menu.
 */
export function menuUnder<TState extends StackState>(
  state: TState,
): (Omit<TState, 'routes'> & { routes: { name: string }[] }) | null {
  if (state.routes[0]?.name === MENU) return null
  return {
    ...state,
    index: state.index + 1,
    routes: [{ name: MENU }, ...state.routes],
  }
}

/** How many pages a tap on « Menu » closes to show the Menu again. */
export const pagesOverMenu = (state?: { index?: number }): number =>
  state?.index ?? 0
