import { PaperclipIcon } from 'lucide-react'
import { GIVE_FILE } from '@capi/shared/given-files'
import { DOCUMENT_ACCEPT } from '@capi/shared/import-queue'

/** The field's paperclip (#1676): the device's own file picker, at once. */
export function GiveKey({ onGive }: { onGive: (files: File[]) => void }) {
  return (
    <label
      title={GIVE_FILE}
      className="text-primary touch-hitbox focus-within:ring-ring/85 active:bg-primary/15 md:hover:bg-primary/10 relative grid size-[40px] shrink-0 cursor-pointer place-items-center rounded-full focus-within:ring-3"
    >
      <PaperclipIcon aria-hidden className="size-[21px]" />
      <input
        type="file"
        multiple
        accept={DOCUMENT_ACCEPT}
        aria-label={GIVE_FILE}
        className="sr-only"
        onChange={(event) => {
          onGive([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
    </label>
  )
}
