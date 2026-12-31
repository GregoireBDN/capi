/**
 * Whether an event comes from what floats over every panel, which must work
 * without closing the one open: a toast's « Annuler » (an undo of something
 * done in the panel), or the app's own (`data-over-panels`: the testers' tab,
 * #1845).
 */
export function fromOverPanels(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('[data-sonner-toaster], [data-over-panels]') !== null
  )
}
