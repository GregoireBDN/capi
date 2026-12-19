import * as React from 'react'

/**
 * Whether the content of the full-screen panel holding `bar` has scrolled
 * under it (#1212, the owner's « B · Fondu + trait »): the bar has the
 * panel's own colour and draws its fine line only then.
 *
 * `scroll` does not bubble, so the panel listens in the capture phase: any
 * scrolling body inside it counts (`data-sheet-scroll`, a list, the panel).
 * A body replaced without scrolling (a stepped editor's next step) is
 * checked again when the panel's content changes.
 */
export function useScrolledUnder(
  bar: HTMLElement | null,
  enabled: boolean,
): boolean {
  const [scrolled, setScrolled] = React.useState(false)
  React.useEffect(() => {
    const panel = enabled
      ? bar?.closest<HTMLElement>('[data-slot=sheet-content]')
      : null
    if (!panel) return
    let last: HTMLElement | null = null
    const check = () =>
      setScrolled(last !== null && last.isConnected && last.scrollTop > 0)
    const onScroll = (event: Event) => {
      const target = event.target
      if (!(target instanceof HTMLElement) || bar?.contains(target)) return
      last = target
      check()
    }
    const changes = new MutationObserver(check)
    changes.observe(panel, { childList: true, subtree: true })
    panel.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      changes.disconnect()
      panel.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [bar, enabled])
  return enabled && scrolled
}
