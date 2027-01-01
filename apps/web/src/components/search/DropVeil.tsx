import { FileUpIcon } from 'lucide-react'
import { DROP_FILES } from '@capi/shared/given-files'
import { useFileDrop } from './use-file-drop'

/**
 * Files held over the window (#1676): the whole panel takes them. `off`:
 * they are neither taken nor opened by the browser.
 */
export function DropVeil({
  off,
  onFiles,
}: {
  off: boolean
  onFiles: (files: File[]) => void
}) {
  const over = useFileDrop((files) => {
    if (!off) onFiles(files)
  })
  if (off || !over) return null
  return (
    <div className="bg-background/70 animate-in fade-in pointer-events-none absolute inset-0 z-30 p-[16px] backdrop-blur-md duration-150">
      <div className="border-primary bg-primary/10 text-primary grid size-full place-content-center justify-items-center gap-[14px] rounded-[26px] border-2 border-dashed">
        <span
          aria-hidden
          className="key-primary grid size-[84px] place-items-center rounded-full"
        >
          <FileUpIcon className="size-[38px]" />
        </span>
        <span role="status" className="text-[24px] font-semibold">
          {DROP_FILES}
        </span>
      </div>
    </div>
  )
}
