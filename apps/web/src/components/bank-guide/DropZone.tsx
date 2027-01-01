import { cn } from '@capi/ui/lib/utils'
import { FileUpIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

/** What the guide's last screen does with the bank's file. */
export interface GuideDrop {
  /** Clicked: the file picker opens. */
  onOpen: () => void
  /** Dragged from the computer: the files, at least one. */
  onFiles: (files: File[]) => void
}

const carriesFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes('Files') ?? false

/**
 * Files dropped anywhere in the window while the zone is there: one that
 * misses it would make the browser leave Capi to open the file. Caught
 * before the page under a panel, which may take files too.
 */
function useWindowDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false)
  const take = useRef(onFiles)
  useEffect(() => {
    take.current = onFiles
  })
  useEffect(() => {
    const onOver = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      event.stopPropagation()
      setOver(true)
    }
    const onLeave = (event: DragEvent) => {
      // Out of the window, not from one element to the next.
      if (event.relatedTarget === null) setOver(false)
    }
    const onDrop = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      event.stopPropagation()
      setOver(false)
      const files = [...(event.dataTransfer?.files ?? [])]
      if (files.length > 0) take.current(files)
    }
    window.addEventListener('dragover', onOver, true)
    window.addEventListener('dragleave', onLeave, true)
    window.addEventListener('drop', onDrop, true)
    return () => {
      window.removeEventListener('dragover', onOver, true)
      window.removeEventListener('dragleave', onLeave, true)
      window.removeEventListener('drop', onDrop, true)
    }
  }, [])
  return over
}

/**
 * The guide's last screen is Capi's own (the owner, 2027-01-01: « ici il
 * faut une zone pour déposer en drag n drop »): the file is dropped on it
 * or chosen with a click. On a computer only (« pas en mode tel »): a
 * phone keeps the drawing and its key. As tall as the drawings before
 * it, so nothing moves.
 */
export function DropZone({
  drop,
  pdf = false,
}: {
  drop: GuideDrop
  /** The bank gives a PDF there, not a CSV. */
  pdf?: boolean
}) {
  const over = useWindowDrop(drop.onFiles)
  return (
    <button
      type="button"
      aria-label="Choisir mon fichier"
      data-over={over || undefined}
      onClick={drop.onOpen}
      className={cn(
        'border-primary/40 bg-primary/5 hidden h-[228px] w-full cursor-pointer flex-col items-center justify-center gap-[10px] rounded-[16px] border-2 border-dashed select-none md:flex',
        'hover:bg-primary/10 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        'transition-colors duration-150 motion-reduce:transition-none',
        'data-over:border-primary data-over:bg-primary/15',
      )}
    >
      <span
        className={cn(
          'bg-primary text-primary-foreground grid size-[56px] place-items-center rounded-full transition-transform duration-150 motion-reduce:transition-none',
          over && 'scale-110',
        )}
      >
        <FileUpIcon aria-hidden className="size-[26px]" />
      </span>
      <span className="text-[17px] font-semibold">
        {over ? (
          'Lâche-le ici'
        ) : (
          <>
            <span className="pointer-coarse:hidden">Glisse ton relevé ici</span>
            <span className="hidden pointer-coarse:inline">
              Choisir mon relevé
            </span>
          </>
        )}
      </span>
      <span className="text-muted-foreground text-[14px]">
        {pdf ? 'PDF' : 'CSV'}
      </span>
    </button>
  )
}
