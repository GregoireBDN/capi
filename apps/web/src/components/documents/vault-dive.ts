/**
 * Resolves once React has swapped the door for the folders (no frames run
 * during a view transition's update, so this checks on timers), at most
 * after a second.
 */
async function swapped(gone: () => boolean): Promise<void> {
  for (let tries = 0; tries < 60 && !gone(); tries++) {
    await new Promise((done) => setTimeout(done, 16))
  }
}

const doorGone = () => !document.querySelector('[data-testid="vault-door"]')

/**
 * The swap from the open door to the folders, as a view transition (the
 * owner, 2026-12-18: « qu'on rentre dans le coffre », then « pas smooth »):
 * the browser freezes the open vault as one picture and zooms it into its
 * lit inside while the folders fade in (`vault` in globals.css), on the
 * compositor, so the 3D door never re-paints at every frame. Without view
 * transitions it just swaps.
 */
export async function diveIn(swap: () => Promise<void>): Promise<void> {
  if (!('startViewTransition' in document)) return swap()
  const dive = document.startViewTransition(async () => {
    await swap()
    await swapped(doorGone)
  })
  await dive.updateCallbackDone.catch(() => undefined)
}
