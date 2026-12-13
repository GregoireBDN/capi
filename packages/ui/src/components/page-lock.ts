import * as React from 'react'

/**
 * While a full-screen editor is open, the page behind it cannot scroll, not
 * even when iOS scrolls the document to reveal a focused field (the classic
 * `position: fixed` body lock; `overflow: hidden` alone does not stop iOS):
 * only the visual viewport can still pan, and the editor follows it.
 */
function usePageLock(enabled: boolean) {
  React.useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const body = document.body
    const scrollY = window.scrollY
    const before = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    }
    Object.assign(body.style, {
      position: 'fixed',
      top: `-${scrollY}px`,
      left: '0',
      right: '0',
      width: '100%',
    })
    const keepTop = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0)
    }
    window.addEventListener('scroll', keepTop)
    return () => {
      window.removeEventListener('scroll', keepTop)
      Object.assign(body.style, before)
      window.scrollTo(0, scrollY)
    }
  }, [enabled])
}

export { usePageLock }
