import { useEffect, useRef, useState } from 'react'

/** Files, not a word or a link dragged on the page. */
const holdsFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes('Files') ?? false

/**
 * Files dropped anywhere while the panel is open (#1676): `over` as long as
 * they are held over the window. Beside the panel too: the browser would
 * open the file in Capi's place.
 */
export function useFileDrop(onFiles: (files: File[]) => void): boolean {
  const [over, setOver] = useState(false)
  const given = useRef(onFiles)
  useEffect(() => {
    given.current = onFiles
  })
  useEffect(() => {
    function onDragOver(event: DragEvent) {
      if (!holdsFiles(event)) return
      event.preventDefault()
      setOver(true)
    }
    function onDragLeave(event: DragEvent) {
      // Out of the window, not from one element to the next.
      if (event.relatedTarget === null) setOver(false)
    }
    function onDrop(event: DragEvent) {
      if (!holdsFiles(event)) return
      event.preventDefault()
      event.stopPropagation()
      setOver(false)
      given.current([...(event.dataTransfer?.files ?? [])])
    }
    // First to hear it: a page under the panel has its own place to drop.
    const first = { capture: true }
    window.addEventListener('dragover', onDragOver, first)
    window.addEventListener('dragleave', onDragLeave, first)
    window.addEventListener('drop', onDrop, first)
    return () => {
      window.removeEventListener('dragover', onDragOver, first)
      window.removeEventListener('dragleave', onDragLeave, first)
      window.removeEventListener('drop', onDrop, first)
    }
  }, [])
  return over
}
